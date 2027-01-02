import { constants } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { lstat, open, readdir, realpath, unlink, type FileHandle } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import type { ModelFormat } from '#lib/formats.ts';

const FORMATS: Record<string, ModelFormat> = {
	'.stl': 'stl',
	'.3mf': '3mf',
	'.step': 'step',
	'.stp': 'step'
};

/** Folders that NAS systems create for their own use */
const SYSTEM_FOLDERS = new Set(['@eaDir', '#recycle', '#snapshot', 'lost+found']);

/** Whether the app shows files and folders with this name */
export const isVisible = (name: string) => !name.startsWith('.') && !SYSTEM_FOLDERS.has(name);

/** In the model folder, so that deleting only renames. The dot hides it from scans. */
export const TRASH_FOLDER = '.benchytheca-trash';

/** Uploads are written under such a name first. The dot hides them from scans. */
export const temporaryName = () => `.benchytheca-upload-${randomUUID()}`;
const TEMPORARY = /^\.benchytheca-upload-[0-9a-f-]{36}$/;
const LEFTOVER_MS = 24 * 60 * 60_000;

export function formatOf(name: string): ModelFormat | undefined {
	return FORMATS[extname(name).toLowerCase()];
}

export interface FileStats {
	size: number;
	mtime: number;
}

export interface DiskContents {
	/** Relative folder paths, parents before children, starting with '' */
	folders: string[];
	files: Map<string, FileStats>;
	/** Files of uploads that are running or were cut off */
	temporary: string[];
	/** Paths that exist but could not be read. Nothing is known about what is below them. */
	unreadable: Set<string>;
	/** True when the root has no entries at all, hidden ones included */
	rootEmpty: boolean;
}

const isNotFound = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';

/**
 * Lists everything below `root`. Symbolic links are ignored, so the walk never leaves the folder.
 * Rejects only when the root itself cannot be read.
 */
export async function walk(root: string, signal?: AbortSignal): Promise<DiskContents> {
	const contents: DiskContents = {
		folders: [''],
		files: new Map(),
		temporary: [],
		unreadable: new Set(),
		rootEmpty: false
	};

	// Grows while it is being iterated
	for (const folder of contents.folders) {
		signal?.throwIfAborted();
		let entries;
		try {
			entries = await readdir(join(root, folder), { withFileTypes: true });
		} catch (error) {
			if (folder === '') throw error;
			contents.unreadable.add(folder);
			continue;
		}
		if (folder === '') contents.rootEmpty = entries.length === 0;

		await Promise.all(
			entries.map(async (entry) => {
				const path = folder ? `${folder}/${entry.name}` : entry.name;
				if (entry.isFile() && TEMPORARY.test(entry.name)) contents.temporary.push(path);
				if (!isVisible(entry.name)) return;
				if (entry.isDirectory()) {
					contents.folders.push(path);
				} else if (entry.isFile() && formatOf(entry.name)) {
					try {
						contents.files.set(path, await statFile(root, path));
					} catch (error) {
						if (!isNotFound(error)) contents.unreadable.add(path);
					}
				}
			})
		);
	}
	return contents;
}

export async function statFile(root: string, path: string): Promise<FileStats> {
	const stats = await lstat(join(root, path));
	return { size: stats.size, mtime: Math.trunc(stats.mtimeMs) };
}

/** Removes files of uploads that a crash cut off. Running uploads change theirs all the time. */
export async function removeLeftovers(root: string, paths: string[]): Promise<void> {
	for (const path of paths) {
		try {
			const { mtime } = await statFile(root, path);
			if (Date.now() - mtime > LEFTOVER_MS) await unlink(join(root, path));
		} catch (error) {
			if (!isNotFound(error)) console.warn(`Could not remove ${JSON.stringify(path)}:`, error);
		}
	}
}

/**
 * The absolute path of something that exists below `root`. Returns undefined when it is gone, or
 * when any part of the path is a symbolic link or '..' and could therefore lead outside.
 */
export async function locate(root: string, path: string): Promise<string | undefined> {
	try {
		const realRoot = await realpath(root);
		// Joined by hand, because join() would resolve '..'
		const expected = path ? [realRoot, ...path.split('/')].join(sep) : realRoot;
		return (await realpath(join(root, path))) === expected ? expected : undefined;
	} catch (error) {
		if (isNotFound(error)) return undefined;
		throw error;
	}
}

/** Opens a file below `root` for reading. Returns undefined in the same cases as `locate`. */
export async function openFile(root: string, path: string): Promise<FileHandle | undefined> {
	const located = await locate(root, path);
	if (!located) return undefined;
	try {
		return await open(located, constants.O_RDONLY | constants.O_NOFOLLOW);
	} catch (error) {
		if (isNotFound(error)) return undefined;
		throw error;
	}
}
