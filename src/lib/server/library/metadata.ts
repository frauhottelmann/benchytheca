import { and, asc, count, desc, eq, inArray, isNull, notExists } from 'drizzle-orm';
import type { MetadataErrorCode } from '#lib/i18n.ts';
import type { Db } from '../db/index.ts';
import { models, modelTags, tags } from '../db/schema.ts';
import { indexModel } from './search-index.ts';

export interface MetadataInput {
	title: string;
	notes: string;
	source: string;
	license: string;
	/** Separated by commas */
	tags: string;
}

const LIMITS = { title: 200, notes: 20_000, source: 2000, license: 200, tags: 2000 };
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

/** Stores the metadata, or returns what is wrong with it. */
export function saveMetadata(
	db: Db,
	id: number,
	input: MetadataInput
): MetadataErrorCode | undefined {
	for (const [key, limit] of Object.entries(LIMITS)) {
		if (input[key as keyof MetadataInput].length > limit) return 'tooLong';
	}
	const names = parseTags(input.tags);
	if (names.some((name) => name.length > MAX_TAG)) return 'tagTooLong';
	const source = parseSource(input.source);
	if (source === undefined) return 'invalidSource';

	db.transaction(() => {
		db.update(models)
			.set({
				title: clean(input.title) || null,
				// Forms send line breaks as CRLF
				notes: clean(input.notes.replaceAll('\r\n', '\n')),
				source,
				license: clean(input.license)
			})
			.where(eq(models.id, id))
			.run();

		db.delete(modelTags).where(eq(modelTags.modelId, id)).run();
		for (const name of names) {
			const key = tagKey(name);
			// Keeps the spelling of a tag that exists already
			db.insert(tags).values({ name, key }).onConflictDoNothing().run();
			const { id: tagId } = db.select().from(tags).where(eq(tags.key, key)).get()!;
			db.insert(modelTags).values({ modelId: id, tagId }).run();
		}
		removeUnusedTags(db);
		indexModel(db, id);
	});
	return undefined;
}

export function removeUnusedTags(db: Db): void {
	const uses = db.select().from(modelTags).where(eq(modelTags.tagId, tags.id));
	db.delete(tags).where(notExists(uses)).run();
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

/** All tags of models that are not missing, the most frequent first */
export function allTags(db: Db): { name: string; count: number }[] {
	return db
		.select({ name: tags.name, count: count() })
		.from(tags)
		.innerJoin(modelTags, eq(modelTags.tagId, tags.id))
		.innerJoin(models, and(eq(models.id, modelTags.modelId), isNull(models.missingSince)))
		.groupBy(tags.id)
		.orderBy(desc(count()), asc(tags.key))
		.all();
}
