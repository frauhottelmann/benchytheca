import { and, asc, eq, inArray, isNotNull, isNull, notInArray, sql } from 'drizzle-orm';
import type { Locale, MetadataErrorCode } from '#lib/i18n.ts';
import { nameOf, parentOf } from '#lib/paths.ts';
import type { Db } from '../db/index.ts';
import { models, objects, objectTags, tags } from '../db/schema.ts';
import { parseMetadata, removeUnusedTags, storeTags, type MetadataInput } from './metadata.ts';
import { indexObject, unindexObject } from './search-index.ts';

/** All objects, for choosing one */
export function listObjects(db: Db, locale: Locale): { id: number; title: string }[] {
	const collator = new Intl.Collator(locale, { numeric: true });
	return db
		.select({ id: objects.id, title: objects.title })
		.from(objects)
		.all()
		.sort((a, b) => collator.compare(a.title, b.title));
}

/** Creates an object from the models and returns its id, or what is wrong with the title. */
export function createObject(
	db: Db,
	input: string,
	modelIds: number[]
): number | MetadataErrorCode {
	const parsed = parseMetadata({ title: input, source: '', license: '', tags: '' });
	if (typeof parsed === 'string') return parsed;
	const { title } = parsed;
	if (!title) return 'titleMissing';
	return db.transaction(() => {
		const { id } = db.insert(objects).values({ title }).returning().get();
		indexObject(db, id);
		addToObject(db, id, modelIds);
		return id;
	});
}

/** Takes the models out of other objects, as each belongs to one at most. */
export function addToObject(db: Db, id: number, modelIds: number[]): void {
	assign(db, modelIds, id);
}

/** The files and their own details stay as they are. An object without files disappears. */
export function removeFromObject(db: Db, id: number, modelIds: number[]): void {
	const own = db.select({ id: models.id }).from(models).where(eq(models.objectId, id)).all();
	const chosen = new Set(modelIds);
	assign(
		db,
		own.map((model) => model.id).filter((modelId) => chosen.has(modelId)),
		null
	);
}

function assign(db: Db, modelIds: number[], objectId: number | null): void {
	db.transaction(() => {
		// One by one, as the number of variables in a statement is limited
		for (const id of modelIds) {
			db.update(objects).set({ coverId: null }).where(eq(objects.coverId, id)).run();
			db.update(models).set({ objectId }).where(eq(models.id, id)).run();
		}
		removeEmptyObjects(db);
	});
}

/** To be called when models were deleted or moved to other objects. */
export function removeEmptyObjects(db: Db): void {
	const used = db
		.selectDistinct({ id: models.objectId })
		.from(models)
		.where(isNotNull(models.objectId));
	const empty = db.select().from(objects).where(notInArray(objects.id, used)).all();
	for (const { id } of empty) dissolveObject(db, id);
}

/**
 * Removes the object with its own details, but leaves its files and theirs alone. They take its
 * place in collections.
 */
export function dissolveObject(db: Db, id: number): void {
	db.transaction(() => {
		db.run(sql`INSERT OR IGNORE INTO collection_items (collection_id, model_id)
			SELECT items.collection_id, models.id FROM collection_items AS items
			JOIN models ON models.object_id = items.object_id WHERE items.object_id = ${id}`);
		db.delete(objects).where(eq(objects.id, id)).run();
		unindexObject(db, id);
		removeUnusedTags(db);
	});
}

/** Stores the details, or returns what is wrong with them. */
export function saveObject(
	db: Db,
	id: number,
	input: MetadataInput
): MetadataErrorCode | undefined {
	const parsed = parseMetadata(input);
	if (typeof parsed === 'string') return parsed;
	const { title, source, license, names } = parsed;
	if (!title) return 'titleMissing';
	db.transaction(() => {
		db.update(objects).set({ title, source, license }).where(eq(objects.id, id)).run();
		db.delete(objectTags).where(eq(objectTags.objectId, id)).run();
		for (const tagId of storeTags(db, names)) {
			db.insert(objectTags).values({ objectId: id, tagId }).run();
		}
		removeUnusedTags(db);
		indexObject(db, id);
	});
	return undefined;
}

/** Chooses the file whose preview represents the object, or leaves that to the app. */
export function setCover(db: Db, id: number, modelId: number | null): void {
	const own =
		modelId !== null &&
		db
			.select()
			.from(models)
			.where(and(eq(models.id, modelId), eq(models.objectId, id)))
			.get();
	db.update(objects)
		.set({ coverId: own ? modelId : null })
		.where(eq(objects.id, id))
		.run();
}

/** Names of the tags that each object has itself */
export function objectTagsOf(db: Db, ids: number[]): Map<number, string[]> {
	const result = new Map<number, string[]>(ids.map((id) => [id, []]));
	const rows = db
		.select({ id: objectTags.objectId, name: tags.name })
		.from(objectTags)
		.innerJoin(tags, eq(tags.id, objectTags.tagId))
		.where(inArray(objectTags.objectId, ids))
		.orderBy(asc(tags.key))
		.all();
	for (const { id, name } of rows) result.get(id)!.push(name);
	return result;
}

/** Paths of its files that are not missing, and the lowest folder that contains all of them */
export function objectPaths(db: Db, id: number): { paths: string[]; folder: string } {
	const paths = db
		.select({ path: models.path })
		.from(models)
		.where(and(eq(models.objectId, id), isNull(models.missingSince)))
		.orderBy(models.path)
		.all()
		.map(({ path }) => path);
	let folder = parentOf(paths[0] ?? '');
	while (folder && !paths.every((path) => path.startsWith(`${folder}/`))) folder = parentOf(folder);
	return { paths, folder };
}

/** A title may contain anything, but not every system accepts that as the name of a folder. */
export function folderNameFor(title: string): string {
	const name = title.replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g, '_').replace(/^[. ]+|[. ]+$/g, '');
	return nameOf(name) || 'object';
}
