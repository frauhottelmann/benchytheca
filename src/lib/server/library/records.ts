import { and, asc, desc, eq, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import { nameOf, parentOf, withAncestors } from '#lib/paths.ts';
import type { Db } from '../db/index.ts';
import { folders, models, trash } from '../db/schema.ts';
import { isBelow } from './browse.ts';
import { indexModel } from './search-index.ts';
import { formatOf, type FileStats } from './walk.ts';

/** Records the folder and everything above it. Returns its id. */
export function storeFolder(db: Db, path: string): number {
	return db.transaction((tx) => {
		let parentId: number | null = null;
		for (const folder of withAncestors(path)) {
			const known = tx.select().from(folders).where(eq(folders.path, folder)).get();
			parentId = (known ?? tx.insert(folders).values({ path: folder, parentId }).returning().get())
				.id;
		}
		return parentId!;
	});
}

/** Records a file. One that is missing and has the same content is taken to have moved here. */
export function storeModel(
	db: Db,
	folderId: number,
	path: string,
	stats: FileStats,
	checksum: string
): 'added' | 'moved' | 'changed' | 'touched' {
	const values = {
		...stats,
		path,
		checksum,
		folderId,
		format: formatOf(path)!,
		missingSince: null
	};
	return db.transaction((tx) => {
		const known = tx
			.select()
			.from(models)
			.where(and(eq(models.path, path), isNull(models.trashId)))
			// The one that is there comes before missing ones, and then the latest
			.orderBy(asc(isNotNull(models.missingSince)), desc(models.missingSince))
			.get();
		if (known) {
			tx.update(models).set(values).where(eq(models.id, known.id)).run();
			return known.checksum === checksum ? 'touched' : 'changed';
		}

		const candidates = tx
			.select()
			.from(models)
			.where(
				and(eq(models.checksum, checksum), isNotNull(models.missingSince), isNull(models.trashId))
			)
			.orderBy(models.missingSince)
			.all();
		const moved =
			candidates.findLast((model) => nameOf(model.path) === nameOf(path)) ?? candidates.at(-1);
		if (moved) {
			tx.update(models).set(values).where(eq(models.id, moved.id)).run();
			indexModel(db, moved.id);
			return 'moved';
		}

		const { id } = tx.insert(models).values(values).returning().get();
		indexModel(db, id);
		return 'added';
	});
}

/** The file or folder itself and everything below it */
const atOrBelow = (column: SQLiteColumn, path: string): SQL =>
	or(eq(column, path), isBelow(column, path))!;

/** Removes the folder and its subfolders. Their models no longer belong to any folder. */
function removeFolders(db: Db, path: string): void {
	db.delete(folders).where(atOrBelow(folders.path, path)).run();
}

/** To be called when something is about to appear where the disk has nothing any more. */
function clearPlace(db: Db, path: string): void {
	db.update(models)
		.set({ missingSince: new Date() })
		.where(and(atOrBelow(models.path, path), isNull(models.missingSince)))
		.run();
	removeFolders(db, path);
}

const modelsAt = (db: Db, path: string, condition?: SQL) =>
	db
		.select({ id: models.id, path: models.path })
		.from(models)
		.where(and(atOrBelow(models.path, path), isNull(models.trashId), condition))
		.all();

/** Follows a file or folder that the app has moved or renamed. */
export function moveRecords(db: Db, kind: 'file' | 'folder', from: string, to: string): void {
	db.transaction(() => {
		clearPlace(db, to);
		const parentId = storeFolder(db, parentOf(to));
		if (kind === 'file') {
			const [model] = modelsAt(db, from, isNull(models.missingSince));
			if (!model) return;
			db.update(models).set({ path: to, folderId: parentId }).where(eq(models.id, model.id)).run();
			indexModel(db, model.id);
			return;
		}
		// The ids stay the same, so models do not have to be told
		const moved = sql<string>`${to} || substr(${folders.path}, length(${from}) + 1)`;
		db.update(folders).set({ path: moved }).where(atOrBelow(folders.path, from)).run();
		db.update(folders).set({ parentId }).where(eq(folders.path, to)).run();
		for (const { id, path } of modelsAt(db, from)) {
			db.update(models)
				.set({ path: to + path.slice(from.length) })
				.where(eq(models.id, id))
				.run();
			indexModel(db, id);
		}
	});
}

/** Follows something into the trash. Files that were missing before stay missing. */
export function trashRecords(db: Db, trashId: number, from: string, to: string): void {
	db.transaction(() => {
		for (const { id, path } of modelsAt(db, from, isNull(models.missingSince))) {
			db.update(models)
				.set({
					path: to + path.slice(from.length),
					trashId,
					missingSince: new Date(),
					folderId: null
				})
				.where(eq(models.id, id))
				.run();
		}
		removeFolders(db, from);
	});
}

/** Follows something out of the trash. */
export function restoreRecords(
	db: Db,
	entry: { id: number; kind: 'file' | 'folder' },
	from: string,
	to: string
): void {
	db.transaction(() => {
		clearPlace(db, to);
		storeFolder(db, entry.kind === 'folder' ? to : parentOf(to));
		const restored = db.select().from(models).where(eq(models.trashId, entry.id)).all();
		for (const { id, path } of restored) {
			const target = to + path.slice(from.length);
			db.update(models)
				.set({
					path: target,
					trashId: null,
					missingSince: null,
					folderId: storeFolder(db, parentOf(target))
				})
				.where(eq(models.id, id))
				.run();
			indexModel(db, id);
		}
		db.delete(trash).where(eq(trash.id, entry.id)).run();
	});
}
