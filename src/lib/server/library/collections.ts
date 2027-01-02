import { and, count, eq, inArray, ne, or, sql } from 'drizzle-orm';
import type { CollectionErrorCode, Locale } from '#lib/i18n.ts';
import { nameOf } from '#lib/paths.ts';
import type { Db } from '../db/index.ts';
import { collectionItems, collections, models, objects } from '../db/schema.ts';
import { tagKey } from './metadata.ts';
import { loadEntries, PAGE_SIZE } from './search.ts';

// Collections are personal, so everything that is called with an id from outside takes the user too

const MAX_NAME = 100;
const MAX_DESCRIPTION = 2000;

type Collection = typeof collections.$inferSelect;
type Kind = 'model' | 'object';

const byName = (locale: Locale) => {
	const collator = new Intl.Collator(locale, { numeric: true });
	return (a: { name: string }, b: { name: string }) => collator.compare(a.name, b.name);
};

/** True for models that are there, and for objects that have a file that is */
const isPresent = or(
	sql`${collectionItems.modelId} IN (SELECT id FROM models WHERE missing_since IS NULL)`,
	sql`${collectionItems.objectId} IN (
		SELECT object_id FROM models WHERE missing_since IS NULL AND object_id IS NOT NULL
	)`
);

/** All collections of the user, with the number of entries that can be shown */
export function listCollections(
	db: Db,
	userId: number,
	locale: Locale
): (Collection & { count: number })[] {
	const counts = new Map(
		db
			.select({ id: collectionItems.collectionId, count: count() })
			.from(collectionItems)
			.innerJoin(collections, eq(collections.id, collectionItems.collectionId))
			.where(and(eq(collections.userId, userId), isPresent))
			.groupBy(collectionItems.collectionId)
			.all()
			.map(({ id, count }) => [id, count])
	);
	return db
		.select()
		.from(collections)
		.where(eq(collections.userId, userId))
		.all()
		.map((collection) => ({ ...collection, count: counts.get(collection.id) ?? 0 }))
		.sort(byName(locale));
}

/** Undefined if there is no such collection, or if it belongs to somebody else */
export const findCollection = (db: Db, userId: number, id: number): Collection | undefined =>
	db
		.select()
		.from(collections)
		.where(and(eq(collections.id, id), eq(collections.userId, userId)))
		.get();

interface CollectionInput {
	name: string;
	description: string;
}

/** What is to be stored, or what is wrong with it */
function parse(db: Db, userId: number, input: CollectionInput, ownId = 0) {
	const name = input.name.normalize('NFC').trim().replace(/\s+/g, ' ');
	const description = input.description.replaceAll('\r\n', '\n').normalize('NFC').trim();
	if (!name) return 'nameMissing';
	if (name.length > MAX_NAME || description.length > MAX_DESCRIPTION) return 'tooLong';
	const key = tagKey(name);
	const same = db
		.select()
		.from(collections)
		.where(and(eq(collections.userId, userId), eq(collections.key, key), ne(collections.id, ownId)))
		.get();
	return same ? 'nameTaken' : { name, key, description };
}

/** Returns its id, or what is wrong with the input. */
export function createCollection(
	db: Db,
	userId: number,
	input: CollectionInput
): number | CollectionErrorCode {
	const values = parse(db, userId, input);
	if (typeof values === 'string') return values;
	return db
		.insert(collections)
		.values({ userId, ...values })
		.returning()
		.get().id;
}

export function saveCollection(
	db: Db,
	{ id, userId }: Collection,
	input: CollectionInput
): CollectionErrorCode | undefined {
	const values = parse(db, userId, input, id);
	if (typeof values === 'string') return values;
	db.update(collections).set(values).where(eq(collections.id, id)).run();
	return undefined;
}

/** What it contains stays. */
export function deleteCollection(db: Db, id: number): void {
	db.delete(collections).where(eq(collections.id, id)).run();
}

const item = (kind: Kind, id: number) => (kind === 'model' ? { modelId: id } : { objectId: id });
const isItem = (kind: Kind, id: number) =>
	eq(kind === 'model' ? collectionItems.modelId : collectionItems.objectId, id);

/** The models or objects have to exist. Those that are already in the collection are left alone. */
export function addItems(db: Db, collectionId: number, kind: Kind, ids: number[]): void {
	db.transaction(() => {
		for (const id of ids) {
			db.insert(collectionItems)
				.values({ collectionId, ...item(kind, id) })
				.onConflictDoNothing()
				.run();
		}
	});
}

export function removeItems(db: Db, collectionId: number, kind: Kind, ids: number[]): void {
	db.transaction(() => {
		for (const id of ids) {
			db.delete(collectionItems)
				.where(and(eq(collectionItems.collectionId, collectionId), isItem(kind, id)))
				.run();
		}
	});
}

/** All collections of the user, and whether they contain the model or object */
export function collectionsOf(
	db: Db,
	userId: number,
	kind: Kind,
	id: number,
	locale: Locale
): { id: number; name: string; chosen: boolean }[] {
	const containing = new Set(
		db
			.select({ id: collectionItems.collectionId })
			.from(collectionItems)
			.where(isItem(kind, id))
			.all()
			.map((row) => row.id)
	);
	return db
		.select({ id: collections.id, name: collections.name })
		.from(collections)
		.where(eq(collections.userId, userId))
		.all()
		.map((collection) => ({ ...collection, chosen: containing.has(collection.id) }))
		.sort(byName(locale));
}

/** Puts the model or object into exactly these collections of the user, and into a new one. */
export function setCollections(
	db: Db,
	userId: number,
	kind: Kind,
	id: number,
	{ chosen, newName }: { chosen: number[]; newName: string }
): CollectionErrorCode | undefined {
	const wanted = new Set(chosen);
	if (newName.trim()) {
		const created = createCollection(db, userId, { name: newName, description: '' });
		if (typeof created === 'string') return created;
		wanted.add(created);
	}
	db.transaction(() => {
		const own = db.select().from(collections).where(eq(collections.userId, userId)).all();
		for (const collection of own) {
			const change = wanted.has(collection.id) ? addItems : removeItems;
			change(db, collection.id, kind, [id]);
		}
	});
	return undefined;
}

/** Its models and objects sorted by title, each as it was added */
export function entriesOf(
	db: Db,
	{ id: collectionId, userId }: Pick<Collection, 'id' | 'userId'>,
	locale: Locale,
	requestedPage: number
) {
	const inCollection = eq(collectionItems.collectionId, collectionId);
	const { all } = db.select({ all: count() }).from(collectionItems).where(inCollection).get()!;
	const present = db
		.select({
			objectId: collectionItems.objectId,
			modelId: collectionItems.modelId,
			objectTitle: objects.title,
			title: models.title,
			path: models.path
		})
		.from(collectionItems)
		.leftJoin(models, eq(models.id, collectionItems.modelId))
		.leftJoin(objects, eq(objects.id, collectionItems.objectId))
		.where(and(inCollection, isPresent))
		.all()
		.map((row) => ({
			key: row.objectId ? -row.objectId : row.modelId!,
			name: row.objectTitle ?? row.title ?? nameOf(row.path!)
		}))
		.sort(byName(locale));
	const pages = Math.max(1, Math.ceil(present.length / PAGE_SIZE));
	const page = Math.min(requestedPage, pages);
	const shown = present.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
	return {
		total: present.length,
		/** Missing or in the trash */
		gone: all - present.length,
		page,
		pages,
		entries: loadEntries(
			db,
			shown.map(({ key }) => key),
			userId
		)
	};
}

/** Those of the models that are in a collection of anyone */
export function inCollections(db: Db, modelIds: number[]): number[] {
	return db
		.selectDistinct({ id: collectionItems.modelId })
		.from(collectionItems)
		.where(inArray(collectionItems.modelId, modelIds))
		.all()
		.map(({ id }) => id!);
}
