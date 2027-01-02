import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { contents, models, trash } from '../db/schema.ts';
import { findCopies } from './browse.ts';
import { inCollections } from './collections.ts';
import { removeUnusedTags, tagsOf } from './metadata.ts';
import { withNotes } from './notes.ts';
import { printedByAnyone } from './prints.ts';
import { removeEmptyObjects } from './objects.ts';
import { unindexModel } from './search-index.ts';

const PAGE_SIZE = 60;

export interface MissingModel {
	id: number;
	title: string | null;
	path: string;
	missingSince: Date;
	preview: string | null;
	/** Whether something was entered that would be lost with the entry */
	described: boolean;
	/** Places where the same content still exists */
	copies: string[];
}

export interface DuplicateGroup {
	checksum: string;
	size: number;
	preview: string | null;
	places: { id: number; path: string; described: boolean }[];
}

interface Paged<Entry> {
	total: number;
	/** The page that is shown, which may be lower than the requested one */
	page: number;
	pages: number;
	entries: Entry[];
}

function paging(total: number, requested: number) {
	const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
	const page = Math.min(requested, pages);
	return { total, page, pages, offset: (page - 1) * PAGE_SIZE };
}

const previewOf = (checksum: string, content: { preview: string | null } | null) =>
	content?.preview ? `/previews/${checksum}` : null;

/**
 * Tells which models have anything that was entered by hand. The notes, collections and marks of all
 * users count.
 */
function describedOf(db: Db, rows: (typeof models.$inferSelect)[]): Set<number> {
	const ids = rows.map(({ id }) => id);
	const tags = tagsOf(db, ids);
	const described = new Set([
		...withNotes(db, ids),
		...inCollections(db, ids),
		...printedByAnyone(db, ids)
	]);
	for (const { id, title, source, license, objectId } of rows) {
		if (title || source || license || objectId || tags.get(id)!.length) described.add(id);
	}
	return described;
}

function duplicates(db: Db) {
	const copies = count().as('copies');
	return db
		.select({
			checksum: models.checksum,
			copies,
			/** Space taken up by all copies but one */
			extra: sql<number>`max(${models.size}) * (count(*) - 1)`.as('extra'),
			first: sql<string>`min(${models.path})`.as('first')
		})
		.from(models)
		.where(isNull(models.missingSince))
		.groupBy(models.checksum)
		.having(sql`${copies} > 1`)
		.as('duplicates');
}

function sumDuplicates(db: Db): { groups: number; extra: number } {
	const groups = duplicates(db);
	return db
		.select({ groups: count(), extra: sql<number>`coalesce(sum(${groups.extra}), 0)` })
		.from(groups)
		.get()!;
}

/** Files in the trash have a page of their own. */
const isMissing = and(isNotNull(models.missingSince), isNull(models.trashId));

const countMissing = (db: Db) => db.select({ n: count() }).from(models).where(isMissing).get()!.n;

export const countIssues = (db: Db) => ({
	missing: countMissing(db),
	duplicates: sumDuplicates(db).groups,
	trash: db.select({ n: count() }).from(trash).get()!.n
});

/** Those that went missing last come first. */
export function listMissing(db: Db, requested: number): Paged<MissingModel> {
	const { offset, ...paged } = paging(countMissing(db), requested);
	const rows = db
		.select()
		.from(models)
		.leftJoin(contents, eq(contents.checksum, models.checksum))
		.where(isMissing)
		.orderBy(desc(models.missingSince), asc(models.path))
		.limit(PAGE_SIZE)
		.offset(offset)
		.all();
	const described = describedOf(
		db,
		rows.map((row) => row.models)
	);
	const entries = rows.map(({ models: model, contents }) => ({
		id: model.id,
		title: model.title,
		path: model.path,
		missingSince: model.missingSince!,
		preview: previewOf(model.checksum, contents),
		described: described.has(model.id),
		copies: findCopies(db, model.checksum)
	}));
	return { ...paged, entries };
}

/** Those that take up the most space come first. */
export function listDuplicates(
	db: Db,
	requested: number
): Paged<DuplicateGroup> & { extra: number } {
	const { groups: total, extra } = sumDuplicates(db);
	const { offset, ...paged } = paging(total, requested);
	const groups = duplicates(db);
	const checksums = db
		.select({ checksum: groups.checksum })
		.from(groups)
		.orderBy(desc(groups.extra), asc(groups.first))
		.limit(PAGE_SIZE)
		.offset(offset)
		.all()
		.map(({ checksum }) => checksum);
	const rows = db
		.select()
		.from(models)
		.leftJoin(contents, eq(contents.checksum, models.checksum))
		.where(and(isNull(models.missingSince), inArray(models.checksum, checksums)))
		.orderBy(asc(models.path))
		.all();
	const described = describedOf(
		db,
		rows.map((row) => row.models)
	);
	const byChecksum = new Map<string, DuplicateGroup>();
	for (const { models: model, contents } of rows) {
		const { checksum, size, id, path } = model;
		const group = byChecksum.get(checksum) ?? {
			checksum,
			size,
			preview: previewOf(checksum, contents),
			places: []
		};
		group.places.push({ id, path, described: described.has(model.id) });
		byChecksum.set(checksum, group);
	}
	return { ...paged, extra, entries: checksums.map((checksum) => byChecksum.get(checksum)!) };
}

/**
 * Removes entries together with their metadata, but only those whose file is missing.
 * Their previews are removed by the next scan.
 */
export function forgetMissing(db: Db, ids: number[]): void {
	db.transaction(() => {
		for (const id of ids) {
			const { changes } = db
				.delete(models)
				.where(and(eq(models.id, id), isMissing))
				.run();
			if (changes) unindexModel(db, id);
		}
		removeEmptyObjects(db);
		removeUnusedTags(db);
	});
}
