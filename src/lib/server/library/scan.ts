import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { and, count, eq, isNotNull } from 'drizzle-orm';
import { nameOf, parentOf } from '#lib/paths.ts';
import type { Db } from '../db/index.ts';
import { folders, models } from '../db/schema.ts';
import { formatOf, openFile, statFile, walk, type DiskContents, type FileStats } from './walk.ts';

export class ScanError extends Error {
	constructor(
		readonly code: 'rootUnreachable' | 'rootEmpty',
		options?: ErrorOptions
	) {
		super(code, options);
	}
}

export interface ScanOptions {
	db: Db;
	root: string;
	signal?: AbortSignal;
	/** How long the size of a recently changed file has to stay the same */
	settleMs?: number;
	onProgress?: (done: number, total: number) => void;
}

export interface ScanResult {
	added: number;
	moved: number;
	changed: number;
	missing: number;
	unreadable: number;
	unsettled: number;
}

const RECENT_MS = 60_000;

const sameStats = (a: FileStats, b: FileStats) => a.size === b.size && a.mtime === b.mtime;

/** Brings the database in line with the model folder. Only reads from the folder. */
export async function scanLibrary(options: ScanOptions): Promise<ScanResult> {
	const { db, root, signal, settleMs = 1000, onProgress } = options;

	let disk: DiskContents;
	try {
		disk = await walk(root, signal);
	} catch (cause) {
		signal?.throwIfAborted();
		throw new ScanError('rootUnreachable', { cause });
	}
	// An unmounted drive looks like an empty folder
	if (disk.rootEmpty && db.select({ n: count() }).from(models).get()!.n > 0) {
		throw new ScanError('rootEmpty');
	}

	const folderIds = syncFolders(db, disk);
	const result: ScanResult = {
		added: 0,
		moved: 0,
		changed: 0,
		// Before anything is read, so that a new path can be matched with the file that moved there
		missing: markMissing(db, disk),
		unreadable: disk.unreadable.size,
		unsettled: 0
	};

	const toRead = findUnread(db, disk, folderIds);
	if (toRead.some(([, stats]) => Math.abs(Date.now() - stats.mtime) < RECENT_MS)) {
		await delay(settleMs, undefined, { signal });
	}

	onProgress?.(0, toRead.length);
	for (const [index, [path, stats]] of toRead.entries()) {
		signal?.throwIfAborted();
		try {
			const checksum = await readChecksum(root, path, stats, signal);
			if (checksum) {
				const outcome = store(db, folderIds, path, stats, checksum);
				if (outcome !== 'touched') result[outcome]++;
			} else {
				result.unsettled++;
			}
		} catch (error) {
			signal?.throwIfAborted();
			console.warn(`Could not read ${JSON.stringify(path)}:`, error);
			result.unreadable++;
		}
		onProgress?.(index + 1, toRead.length);
	}
	// A moved file was counted as missing first
	result.missing -= result.moved;
	return result;
}

/** Whether the scan could not see if `path` still exists */
function isHidden(path: string, { unreadable }: DiskContents): boolean {
	if (unreadable.size === 0) return false;
	for (let p = path; p; p = parentOf(p)) if (unreadable.has(p)) return true;
	return false;
}

function syncFolders(db: Db, disk: DiskContents): Map<string, number> {
	return db.transaction((tx) => {
		const ids = new Map(
			tx
				.select()
				.from(folders)
				.all()
				.map(({ path, id }) => [path, id])
		);
		const present = new Set(disk.folders);
		for (const [path, id] of ids) {
			if (!present.has(path) && !isHidden(path, disk)) {
				tx.delete(folders).where(eq(folders.id, id)).run();
				ids.delete(path);
			}
		}
		for (const path of disk.folders) {
			if (ids.has(path)) continue;
			const parentId = path === '' ? null : ids.get(parentOf(path))!;
			const { id } = tx.insert(folders).values({ path, parentId }).returning().get();
			ids.set(path, id);
		}
		return ids;
	});
}

/** Returns the number of files that newly went missing */
function markMissing(db: Db, disk: DiskContents): number {
	const missingSince = new Date();
	return db.transaction((tx) => {
		let missing = 0;
		for (const model of tx.select().from(models).all()) {
			if (model.missingSince || disk.files.has(model.path) || isHidden(model.path, disk)) continue;
			tx.update(models).set({ missingSince }).where(eq(models.id, model.id)).run();
			missing++;
		}
		return missing;
	});
}

/** Files whose content has to be read. Unchanged ones that came back are restored right away. */
function findUnread(db: Db, disk: DiskContents, folderIds: Map<string, number>) {
	return db.transaction((tx) => {
		const known = new Map(
			tx
				.select()
				.from(models)
				.all()
				.map((model) => [model.path, model])
		);
		return [...disk.files].filter(([path, stats]) => {
			const model = known.get(path);
			if (!model || !sameStats(model, stats)) return true;
			const folderId = folderIds.get(parentOf(path))!;
			if (model.missingSince || model.folderId !== folderId) {
				tx.update(models)
					.set({ missingSince: null, folderId })
					.where(eq(models.id, model.id))
					.run();
			}
			return false;
		});
	});
}

/** Returns undefined when the file changed since `expected` or while reading */
async function readChecksum(
	root: string,
	path: string,
	expected: FileStats,
	signal?: AbortSignal
): Promise<string | undefined> {
	const file = await openFile(root, path);
	if (!file) return undefined;
	const hash = createHash('sha256');
	// The stream closes the file, also when it fails
	for await (const chunk of file.createReadStream({ highWaterMark: 1024 * 1024, signal })) {
		hash.update(chunk);
	}
	return sameStats(await statFile(root, path), expected) ? hash.digest('hex') : undefined;
}

function store(
	db: Db,
	folderIds: Map<string, number>,
	path: string,
	stats: FileStats,
	checksum: string
): 'added' | 'moved' | 'changed' | 'touched' {
	const values = {
		...stats,
		path,
		checksum,
		folderId: folderIds.get(parentOf(path))!,
		format: formatOf(path)!,
		missingSince: null
	};
	return db.transaction((tx) => {
		const known = tx.select().from(models).where(eq(models.path, path)).get();
		if (known) {
			tx.update(models).set(values).where(eq(models.id, known.id)).run();
			return known.checksum === checksum ? 'touched' : 'changed';
		}

		const candidates = tx
			.select()
			.from(models)
			.where(and(eq(models.checksum, checksum), isNotNull(models.missingSince)))
			.orderBy(models.missingSince)
			.all();
		const moved =
			candidates.findLast((model) => nameOf(model.path) === nameOf(path)) ?? candidates.at(-1);
		if (moved) {
			tx.update(models).set(values).where(eq(models.id, moved.id)).run();
			return 'moved';
		}

		tx.insert(models).values(values).run();
		return 'added';
	});
}
