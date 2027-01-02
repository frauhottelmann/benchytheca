import { and, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import type { ModelFormat } from '#lib/formats.ts';
import type { Locale } from '#lib/i18n.ts';
import { nameOf, parentOf } from '#lib/paths.ts';
import type { SearchQuery } from '#lib/search.ts';
import type { Db } from '../db/index.ts';
import { contents, folders, models, objects } from '../db/schema.ts';
import { isBelow } from './browse.ts';
import { tagKey, tagsOf } from './metadata.ts';
import { objectTagsOf } from './objects.ts';
import { printedInObjects, printedOf } from './prints.ts';
import { fold } from './search-index.ts';

export const PAGE_SIZE = 60;
const MAX_FOLDERS = 12;
/** The index consists of groups of three characters, so it cannot find anything shorter. */
const MIN_INDEXED = 3;

/** A model, or an object that stands for all of its files */
export interface GalleryEntry {
	kind: 'model' | 'object';
	id: number;
	title: string;
	/** Null for objects, whose files may be anywhere */
	folder: string | null;
	/** Each format once */
	formats: ModelFormat[];
	files: number;
	/** How many of the files the user has printed */
	printed: number;
	preview: string | null;
	tags: string[];
}

export interface SearchResult {
	total: number;
	/** The page that is shown, which may be lower than the requested one */
	page: number;
	pages: number;
	entries: GalleryEntry[];
	/** Folders whose own name contains all words */
	folders: string[];
}

/**
 * What the gallery shows once: an object, or a model that belongs to none. Objects have negative
 * keys, so that both kinds fit into one column.
 */
const KEY = sql<number>`coalesce(-${models.objectId}, ${models.id})`;

/**
 * True for models that are found themselves, and for all files of an object if the object or any of
 * its files is. Written in a way that SQLite starts with what is found and not with all models.
 */
const matches = (modelIds: SQL, objectIds: SQL) =>
	sql`(${models.id} IN (${modelIds}) OR ${models.objectId} IN (
		SELECT file.object_id FROM (${modelIds}) AS found CROSS JOIN models AS file ON file.id = found.id
		WHERE file.object_id IS NOT NULL AND file.missing_since IS NULL
		UNION ALL ${objectIds}
	))`;

/** In quotation marks, so that nothing is taken as an operator */
const quote = (word: string) => `"${word.replaceAll('"', '""')}"`;

export function search(db: Db, query: SearchQuery, locale: Locale, userId: number): SearchResult {
	const words = [...new Set(fold(query.text).split(/\s+/).filter(Boolean))];
	const indexed = words.filter((word) => [...word].length >= MIN_INDEXED);
	const conditions: (SQL | undefined)[] = [
		isNull(models.missingSince),
		isBelow(models.path, query.folder),
		query.format ? eq(models.format, query.format) : undefined
	];
	if (query.printed) {
		const printed = sql`(SELECT model_id FROM prints WHERE user_id = ${userId})`;
		conditions.push(
			query.printed === 'yes'
				? sql`${models.id} IN ${printed}`
				: sql`${models.id} NOT IN ${printed}`
		);
	}
	if (query.collection) {
		const items = (column: string) =>
			sql`SELECT ${sql.raw(column)} AS id FROM collection_items
				WHERE ${sql.raw(column)} IS NOT NULL AND collection_id IN (
					SELECT id FROM collections WHERE id = ${query.collection} AND user_id = ${userId}
				)`;
		conditions.push(matches(items('model_id'), items('object_id')));
	}
	for (const name of query.tags) {
		const tag = sql`SELECT id FROM tags WHERE key = ${tagKey(name)}`;
		conditions.push(
			matches(
				sql`SELECT model_id AS id FROM model_tags WHERE tag_id = (${tag})`,
				sql`SELECT object_id FROM object_tags WHERE tag_id = (${tag})`
			)
		);
	}
	for (const word of words) {
		const isIndexed = indexed.includes(word);
		const pattern = `%${word.replace(/[\\%_]/g, '\\$&')}%`;
		const found = (table: string, columns: string[]) =>
			isIndexed
				? sql`${sql.raw(table)} MATCH ${quote(word)}`
				: sql`(${sql.raw(columns.map((name) => `${table}.${name}`).join(' || char(10) || '))})
					LIKE ${pattern} ESCAPE '\\'`;
		// Each word can be in another place, but only the user's own notes count
		conditions.push(
			matches(
				sql`SELECT rowid AS id FROM models_search
					WHERE ${found('models_search', ['title', 'path', 'tags', 'source'])}
					UNION ALL
					SELECT notes.model_id FROM notes_search JOIN notes ON notes.id = notes_search.rowid
					WHERE ${found('notes_search', ['text'])} AND notes.user_id = ${userId}`,
				// Objects have negative ids in the index
				sql`SELECT -rowid FROM models_search
					WHERE ${found('models_search', ['title', 'tags', 'source'])} AND rowid < 0
					UNION ALL
					SELECT object_notes.object_id FROM object_notes_search
					JOIN object_notes ON object_notes.id = object_notes_search.rowid
					WHERE ${found('object_notes_search', ['text'])} AND object_notes.user_id = ${userId}`
			)
		);
	}

	const files = db
		.select({
			id: models.id,
			key: KEY,
			path: models.path,
			title: models.title,
			size: models.size
		})
		.from(models)
		.where(and(...conditions))
		.orderBy(desc(models.createdAt), desc(models.id))
		.all();
	const ranks =
		query.sort === 'relevance' && indexed.length
			? rankModels(db, indexed)
			: new Map<number, number>();
	// Much faster than grouping in the database. An object takes the place of its newest file, and
	// is as relevant as the best of its files and its own details.
	const byKey = new Map<number, (typeof files)[number] & { rank: number }>();
	for (const file of files) {
		const rank = ranks.get(file.id) ?? 0;
		const known = byKey.get(file.key);
		if (known) {
			known.size += file.size;
			known.rank = Math.min(known.rank, rank);
		} else {
			byKey.set(file.key, { ...file, rank: Math.min(rank, ranks.get(file.key) ?? 0) });
		}
	}
	const rows = [...byKey.values()];
	if (ranks.size) rows.sort((a, b) => a.rank - b.rank);
	if (query.sort === 'size') rows.sort((a, b) => b.size - a.size);
	if (query.sort === 'name') {
		const collator = new Intl.Collator(locale, { numeric: true });
		const objectTitles = new Map(
			db
				.select()
				.from(objects)
				.all()
				.map(({ id, title }) => [-id, title])
		);
		const named = rows.map((row) => ({
			row,
			name: objectTitles.get(row.key) ?? row.title ?? nameOf(row.path)
		}));
		named.sort((a, b) => collator.compare(a.name, b.name));
		rows.splice(0, rows.length, ...named.map(({ row }) => row));
	}

	const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
	const page = Math.min(query.page, pages);
	const keys = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(({ key }) => key);
	const filtered = query.tags.length || query.format || query.collection || query.printed;
	const folderNames = page === 1 && !filtered ? words : [];
	return {
		total: rows.length,
		page,
		pages,
		entries: loadEntries(db, keys, userId),
		folders: findFolders(db, folderNames, query.folder, locale)
	};
}

/**
 * The lower, the better. Matches in title, file name and tags count more than those in the source.
 * What is only found by notes has no rank and comes last. Objects have negative ids. Kept out of
 * the search itself, where SQLite would compute it again for every model.
 */
function rankModels(db: Db, words: string[]): Map<number, number> {
	const rows = db.all<{ id: number; rank: number }>(
		sql`SELECT rowid AS id, bm25(models_search, 10, 4, 6, 1) AS rank FROM models_search
			WHERE models_search MATCH ${words.map(quote).join(' OR ')}`
	);
	return new Map(rows.map(({ id, rank }) => [id, rank]));
}

/** In the order of the keys. None of them may be missing. Those of objects are negative. */
export function loadEntries(db: Db, keys: number[], userId: number): GalleryEntry[] {
	const found = new Map<number, GalleryEntry>();
	const modelIds = keys.filter((key) => key > 0);
	for (const entry of loadModels(db, modelIds, userId)) found.set(entry.id, entry);
	const objectIds = keys.filter((key) => key < 0).map((key) => -key);
	for (const entry of loadObjects(db, objectIds, userId)) found.set(-entry.id, entry);
	return keys.map((key) => found.get(key)!);
}

const previewOf = ({ models: model, contents }: FileRow) =>
	contents?.preview ? `/previews/${model.checksum}` : null;

type FileRow = ReturnType<typeof loadFiles>[number];

const loadFiles = (db: Db, condition: SQL | undefined) =>
	db
		.select()
		.from(models)
		.leftJoin(contents, eq(contents.checksum, models.checksum))
		.where(and(condition, isNull(models.missingSince)))
		.all();

/** Those of the models that are not missing */
function loadModels(db: Db, ids: number[], userId: number): GalleryEntry[] {
	const tagNames = tagsOf(db, ids);
	const printed = printedOf(db, userId, ids);
	return loadFiles(db, inArray(models.id, ids)).map((row) => ({
		kind: 'model',
		id: row.models.id,
		title: row.models.title ?? nameOf(row.models.path),
		folder: parentOf(row.models.path),
		formats: [row.models.format],
		files: 1,
		printed: Number(printed.has(row.models.id)),
		preview: previewOf(row),
		tags: tagNames.get(row.models.id)!
	}));
}

/** The files of an object that are not missing, sorted by title */
export function filesOf(db: Db, objectId: number, locale: Locale, userId: number): GalleryEntry[] {
	const ids = db
		.select({ id: models.id })
		.from(models)
		.where(and(eq(models.objectId, objectId), isNull(models.missingSince)))
		.all();
	const collator = new Intl.Collator(locale, { numeric: true });
	return loadModels(
		db,
		ids.map(({ id }) => id),
		userId
	).sort((a, b) => collator.compare(a.title, b.title));
}

function loadObjects(db: Db, ids: number[], userId: number): GalleryEntry[] {
	const tagNames = objectTagsOf(db, ids);
	const printed = printedInObjects(db, userId, ids);
	const files = new Map<number, FileRow[]>(ids.map((id) => [id, []]));
	for (const row of loadFiles(db, inArray(models.objectId, ids))) {
		files.get(row.models.objectId!)!.push(row);
	}
	return db
		.select()
		.from(objects)
		.where(inArray(objects.id, ids))
		.all()
		.map(({ id, title, coverId }) => {
			const rows = files
				.get(id)!
				.sort((a, b) => (a.models.path < b.models.path ? -1 : 1))
				.sort((a, b) => Number(b.models.id === coverId) - Number(a.models.id === coverId));
			return {
				kind: 'object',
				id,
				title,
				folder: null,
				formats: [...new Set(rows.map((row) => row.models.format))].sort(),
				files: rows.length,
				printed: printed.get(id) ?? 0,
				preview: rows.map(previewOf).find((preview) => preview) ?? null,
				tags: tagNames.get(id)!
			};
		});
}

function findFolders(db: Db, words: string[], below: string, locale: Locale): string[] {
	if (!words.length) return [];
	const wanted = words.map((word) => word.toLowerCase());
	return db
		.select({ path: folders.path })
		.from(folders)
		.where(isBelow(folders.path, below))
		.all()
		.map(({ path }) => path)
		.filter((path) => {
			const name = fold(nameOf(path)).toLowerCase();
			return name && wanted.every((word) => name.includes(word));
		})
		.sort(new Intl.Collator(locale, { numeric: true }).compare)
		.slice(0, MAX_FOLDERS);
}
