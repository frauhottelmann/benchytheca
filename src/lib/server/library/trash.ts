import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { and, count, desc, eq, isNull, lt } from 'drizzle-orm';
import { nameOf, parentOf, withAncestors } from '#lib/paths.ts';
import type { Db } from '../db/index.ts';
import { models, trash, users } from '../db/schema.ts';
import { AddError, locateFolder, type Library } from './add.ts';
import { removeUnusedTags } from './metadata.ts';
import { removeEmptyObjects } from './objects.ts';
import { currentPath, locateEntry, place, type Entry } from './organize.ts';
import { restoreRecords, trashRecords } from './records.ts';
import { unindexModel } from './search-index.ts';
import { isVisible, locate, TRASH_FOLDER } from './walk.ts';

const DAY_MS = 24 * 60 * 60_000;
export const KEEP_DAYS = 30;

type Item = typeof trash.$inferSelect;

/** Each entry has a folder of its own, so that equal names do not meet. */
const pathInTrash = ({ location, path }: Pick<Item, 'location' | 'path'>) =>
	`${TRASH_FOLDER}/${location}/${nameOf(path)}`;

export function listTrash(db: Db) {
	return db
		.select({
			id: trash.id,
			kind: trash.kind,
			path: trash.path,
			deletedAt: trash.deletedAt,
			deletedBy: users.name,
			/** Models in a folder */
			models: count(models.id)
		})
		.from(trash)
		.leftJoin(users, eq(users.id, trash.userId))
		.leftJoin(models, eq(models.trashId, trash.id))
		.groupBy(trash.id)
		.orderBy(desc(trash.deletedAt), desc(trash.id))
		.all();
}

/** Where a model in the trash was before */
export function originalPath(db: Db, model: { path: string; trashId: number | null }) {
	if (model.trashId === null) return model.path;
	const item = db.select().from(trash).where(eq(trash.id, model.trashId)).get()!;
	return item.path + model.path.slice(pathInTrash(item).length);
}

// Like those in organize.ts, these functions have to run inside changeEach()

export async function trashEntry(library: Library, entry: Entry, userId: number): Promise<void> {
	const { db, modelsDir } = library;
	const path = currentPath(library, entry);
	const source = await locateEntry(library, entry.kind, path);
	const root = await locateFolder(library, '');
	await mkdir(join(root, TRASH_FOLDER)).catch(ignoreExisting);
	// Not if it is a symbolic link
	const folder = await locate(modelsDir, TRASH_FOLDER);
	if (!folder) throw new AddError('notWritable');

	// Recorded first: after a crash, the files must not be in the trash without anyone knowing
	const item = db
		.insert(trash)
		.values({ kind: entry.kind, path, location: randomUUID(), userId, deletedAt: new Date() })
		.returning()
		.get();
	try {
		await mkdir(join(folder, item.location));
		await rename(source, join(folder, item.location, nameOf(path)));
	} catch (error) {
		db.delete(trash).where(eq(trash.id, item.id)).run();
		await rmdir(join(folder, item.location)).catch(() => {});
		throw error;
	}
	trashRecords(db, item.id, path, pathInTrash(item));
}

/** Moves a copy to the trash, but only if the same content stays in the library elsewhere. */
export async function trashCopy(library: Library, entry: Entry, userId: number): Promise<void> {
	const { db, modelsDir } = library;
	const model = db.select().from(models).where(eq(models.id, entry.id)).get();
	if (!model) throw new AddError('gone');
	const copies = db
		.select()
		.from(models)
		.where(and(eq(models.checksum, model.checksum), isNull(models.missingSince)))
		.all();
	for (const { id, path } of copies) {
		// The last scan may be a while ago
		if (id !== entry.id && (await locate(modelsDir, path))) {
			return trashEntry(library, entry, userId);
		}
	}
	throw new AddError('lastCopy');
}

/** Puts something back where it was and returns its path. */
export async function restore(
	library: Library,
	id: number,
	{ freeName = false } = {}
): Promise<string> {
	const { db, modelsDir, scanner } = library;
	const item = db.select().from(trash).where(eq(trash.id, id)).get();
	const source = item && (await locate(modelsDir, pathInTrash(item)));
	if (!source) throw new AddError('notInTrash');
	await createFolders(library, parentOf(item.path));
	const path = await place(library, item.kind, source, item.path, { freeName });
	restoreRecords(db, item, pathInTrash(item), path);
	await rmdir(join(modelsDir, TRASH_FOLDER, item.location)).catch(() => {});
	// Finds empty subfolders and whatever was new when the folder was deleted
	scanner.request();
	return path;
}

async function createFolders(library: Library, path: string): Promise<void> {
	const root = await locateFolder(library, '');
	for (const folder of withAncestors(path).slice(1)) {
		if (!isVisible(nameOf(folder))) throw new AddError('folderGone');
		await mkdir(join(root, folder)).catch(ignoreExisting);
		// Not if it is a symbolic link by now
		if (!(await locate(library.modelsDir, folder))) throw new AddError('folderGone');
	}
}

/** Deletes something in the trash for good, together with its metadata. */
export async function purge(library: Library, id: number): Promise<void> {
	// Throws if the drive does not seem to be mounted
	await locateFolder(library, '');
	await remove(library.db, library.modelsDir, id);
}

/** Part of every successful scan, so the drive is there and nothing else changes the folder. */
export async function purgeExpired(db: Db, modelsDir: string, now = Date.now()): Promise<void> {
	const expired = db
		.select()
		.from(trash)
		.where(lt(trash.deletedAt, new Date(now - KEEP_DAYS * DAY_MS)))
		.all();
	for (const { id, path } of expired) {
		try {
			await remove(db, modelsDir, id);
		} catch (error) {
			console.warn(`Could not remove ${JSON.stringify(path)} from the trash:`, error);
		}
	}
}

async function remove(db: Db, modelsDir: string, id: number): Promise<void> {
	const item = db.select().from(trash).where(eq(trash.id, id)).get();
	if (!item) return;
	// Undefined if someone has emptied the folder by hand
	const folder = await locate(modelsDir, `${TRASH_FOLDER}/${item.location}`);
	if (folder) await rm(folder, { recursive: true, force: true });
	db.transaction(() => {
		for (const { id } of db.select().from(models).where(eq(models.trashId, item.id)).all()) {
			db.delete(models).where(eq(models.id, id)).run();
			unindexModel(db, id);
		}
		db.delete(trash).where(eq(trash.id, item.id)).run();
		removeEmptyObjects(db);
		removeUnusedTags(db);
	});
}

function ignoreExisting(error: NodeJS.ErrnoException): void {
	if (error.code !== 'EEXIST') throw error;
}
