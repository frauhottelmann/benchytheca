import { and, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import type { ModelFormat } from '#lib/formats.ts';
import type { Locale } from '#lib/i18n.ts';
import { nameOf, parentOf } from '#lib/paths.ts';
import type { SearchQuery } from '#lib/search.ts';
import type { Db } from '../db/index.ts';
import { contents, folders, models, modelTags, tags } from '../db/schema.ts';
import { isBelow } from './browse.ts';
import { tagKey, tagsOf } from './metadata.ts';
import { fold } from './search-index.ts';

export const PAGE_SIZE = 60;
const MAX_FOLDERS = 12;
/** The index consists of groups of three characters, so it cannot find anything shorter. */
const MIN_INDEXED = 3;

export interface GalleryModel {
	id: number;
	title: string;
	folder: string;
	format: ModelFormat;
	preview: string | null;
	tags: string[];
}

export interface SearchResult {
	total: number;
	/** The page that is shown, which may be lower than the requested one */
	page: number;
	pages: number;
	models: GalleryModel[];
	/** Folders whose own name contains all words */
	folders: string[];
}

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
	for (const name of query.tags) {
		conditions.push(
			inArray(
				models.id,
				db
					.select({ id: modelTags.modelId })
					.from(modelTags)
					.innerJoin(tags, eq(tags.id, modelTags.tagId))
					.where(eq(tags.key, tagKey(name)))
			)
		);
	}
	for (const word of words) {
		let inModel, inNote;
		if (indexed.includes(word)) {
			inModel = sql`models_search MATCH ${quote(word)}`;
			inNote = sql`notes_search MATCH ${quote(word)}`;
		} else {
			const pattern = `%${word.replace(/[\\%_]/g, '\\$&')}%`;
			inModel = sql`(title || char(10) || path || char(10) || tags || char(10) || source)
				LIKE ${pattern} ESCAPE '\\'`;
			inNote = sql`notes_search.text LIKE ${pattern} ESCAPE '\\'`;
		}
		// Each word can be in either place, but only the user's own notes count
		conditions.push(
			sql`${models.id} IN (
				SELECT rowid FROM models_search WHERE ${inModel}
				UNION
				SELECT notes.model_id FROM notes_search JOIN notes ON notes.id = notes_search.rowid
				WHERE ${inNote} AND notes.user_id = ${userId}
			)`
		);
	}

	const rows = db
		.select({ id: models.id, path: models.path, title: models.title })
		.from(models)
		.where(and(...conditions))
		.orderBy(
			...(query.sort === 'size' ? [desc(models.size)] : []),
			desc(models.createdAt),
			desc(models.id)
		)
		.all();
	if (query.sort === 'relevance' && indexed.length) {
		const ranks = rankModels(db, indexed);
		rows.sort((a, b) => (ranks.get(a.id) ?? 0) - (ranks.get(b.id) ?? 0));
	}
	if (query.sort === 'name') {
		const collator = new Intl.Collator(locale, { numeric: true });
		const named = rows.map((row) => ({ row, name: row.title ?? nameOf(row.path) }));
		named.sort((a, b) => collator.compare(a.name, b.name));
		rows.splice(0, rows.length, ...named.map(({ row }) => row));
	}

	const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
	const page = Math.min(query.page, pages);
	const ids = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(({ id }) => id);
	const folderNames = page === 1 && !query.tags.length && !query.format ? words : [];
	return {
		total: rows.length,
		page,
		pages,
		models: loadModels(db, ids),
		folders: findFolders(db, folderNames, query.folder, locale)
	};
}

/**
 * The lower, the better. Matches in title, file name and tags count more than those in the source.
 * Models that are only found by their notes have no rank and come last. Kept out of the search
 * itself, where SQLite would compute it again for every model.
 */
function rankModels(db: Db, words: string[]): Map<number, number> {
	const rows = db.all<{ id: number; rank: number }>(
		sql`SELECT rowid AS id, bm25(models_search, 10, 4, 6, 1) AS rank FROM models_search
			WHERE models_search MATCH ${words.map(quote).join(' OR ')}`
	);
	return new Map(rows.map(({ id, rank }) => [id, rank]));
}

/** In the order of the ids */
function loadModels(db: Db, ids: number[]): GalleryModel[] {
	const tagNames = tagsOf(db, ids);
	const rows = db
		.select()
		.from(models)
		.leftJoin(contents, eq(contents.checksum, models.checksum))
		.where(inArray(models.id, ids))
		.all();
	const byId = new Map(rows.map((row) => [row.models.id, row]));
	return ids.map((id) => {
		const { models: model, contents } = byId.get(id)!;
		return {
			id,
			title: model.title ?? nameOf(model.path),
			folder: parentOf(model.path),
			format: model.format,
			preview: contents?.preview ? `/previews/${model.checksum}` : null,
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
