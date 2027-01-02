import { and, asc, eq, inArray, notExists, sql } from 'drizzle-orm';
import type { MetadataErrorCode } from '#lib/i18n.ts';
import type { Db } from '../db/index.ts';
import { models, modelTags, objectTags, tags } from '../db/schema.ts';
import { indexModel } from './search-index.ts';

export interface MetadataInput {
	title: string;
	source: string;
	license: string;
	/** Separated by commas */
	tags: string;
}

const LIMITS = { title: 200, source: 2000, license: 200, tags: 2000 };
const MAX_TAG = 50;

const clean = (text: string) => text.normalize('NFC').trim();
export const tagKey = (name: string) => clean(name).toLowerCase();

export function parseTags(text: string): string[] {
	const names = new Map<string, string>();
	for (const part of text.split(/[,\n]/)) {
		const name = clean(part).replace(/\s+/g, ' ');
		if (name && !names.has(tagKey(name))) names.set(tagKey(name), name);
	}
	return [...names.values()];
}

/** Returns undefined for anything but web addresses. A missing "https://" is added. */
export function parseSource(text: string): string | undefined {
	const source = clean(text);
	if (!source) return '';
	const address = /^[a-z][a-z\d+.-]*:/i.test(source) ? source : `https://${source}`;
	if (!URL.canParse(address)) return undefined;
	const { protocol, hostname, href } = new URL(address);
	return /^https?:$/.test(protocol) && hostname.includes('.') ? href : undefined;
}

/** Brings the input into the form in which it is stored, or returns what is wrong with it. */
export function parseMetadata(input: MetadataInput) {
	for (const [key, limit] of Object.entries(LIMITS)) {
		if (input[key as keyof MetadataInput].length > limit) return 'tooLong';
	}
	const names = parseTags(input.tags);
	if (names.some((name) => name.length > MAX_TAG)) return 'tagTooLong';
	const source = parseSource(input.source);
	if (source === undefined) return 'invalidSource';
	return { title: clean(input.title), source, license: clean(input.license), names };
}

/** Stores the metadata, or returns what is wrong with it. */
export function saveMetadata(
	db: Db,
	id: number,
	input: MetadataInput
): MetadataErrorCode | undefined {
	const parsed = parseMetadata(input);
	if (typeof parsed === 'string') return parsed;
	const { title, source, license, names } = parsed;
	db.transaction(() => {
		db.update(models)
			.set({ title: title || null, source, license })
			.where(eq(models.id, id))
			.run();
		db.delete(modelTags).where(eq(modelTags.modelId, id)).run();
		for (const tagId of storeTags(db, names)) {
			db.insert(modelTags).values({ modelId: id, tagId }).run();
		}
		removeUnusedTags(db);
		indexModel(db, id);
	});
	return undefined;
}

/** Creates the tags that do not exist yet and returns the ids of all of them. */
export function storeTags(db: Db, names: string[]): number[] {
	return names.map((name) => {
		const key = tagKey(name);
		// Keeps the spelling of a tag that exists already
		db.insert(tags).values({ name, key }).onConflictDoNothing().run();
		return db.select().from(tags).where(eq(tags.key, key)).get()!.id;
	});
}

export function removeUnusedTags(db: Db): void {
	const byModels = db.select().from(modelTags).where(eq(modelTags.tagId, tags.id));
	const byObjects = db.select().from(objectTags).where(eq(objectTags.tagId, tags.id));
	db.delete(tags)
		.where(and(notExists(byModels), notExists(byObjects)))
		.run();
}

/** Names of the tags of each model */
export function tagsOf(db: Db, ids: number[]): Map<number, string[]> {
	const result = new Map<number, string[]>(ids.map((id) => [id, []]));
	const rows = db
		.select({ id: modelTags.modelId, name: tags.name })
		.from(modelTags)
		.innerJoin(tags, eq(tags.id, modelTags.tagId))
		.where(inArray(modelTags.modelId, ids))
		.orderBy(asc(tags.key))
		.all();
	for (const { id, name } of rows) result.get(id)!.push(name);
	return result;
}

/**
 * All tags that are in use, the most frequent first. Counted as in the gallery: an object counts
 * once, no matter whether it has the tag itself or some of its files do.
 */
export function allTags(db: Db): { name: string; count: number }[] {
	return db.all(
		// Keeps SQLite from using indexes that make this much slower when most models have tags
		sql`SELECT tags.name, sum(uses.n) AS count FROM (
				SELECT model_tags.tag_id, count(*) AS n
				FROM model_tags NOT INDEXED JOIN models ON models.id = model_tags.model_id
				WHERE models.missing_since IS NULL AND +models.object_id IS NULL
				GROUP BY model_tags.tag_id
				UNION ALL
				SELECT tag_id, count(*) FROM (
					SELECT model_tags.tag_id, models.object_id
					FROM models CROSS JOIN model_tags ON model_tags.model_id = models.id
					WHERE models.missing_since IS NULL AND models.object_id IS NOT NULL
					UNION
					SELECT tag_id, object_id FROM object_tags
					WHERE object_id IN (SELECT object_id FROM models
						WHERE missing_since IS NULL AND object_id IS NOT NULL)
				) GROUP BY tag_id
			) AS uses JOIN tags ON tags.id = uses.tag_id
			GROUP BY tags.id ORDER BY count DESC, tags.key`
	);
}
