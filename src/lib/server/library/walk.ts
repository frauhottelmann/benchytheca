import { constants } from 'node:fs';
import { lstat, open, readdir, realpath, type FileHandle } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';

export type ModelFormat = 'stl' | '3mf' | 'step';

const FORMATS: Record<string, ModelFormat> = {
	'.stl': 'stl',
	'.3mf': '3mf',
	'.step': 'step',
	'.stp': 'step'
};

/** Folders that NAS systems create for their own use */
const SYSTEM_FOLDERS = new Set(['@eaDir', '#recycle', '#snapshot', 'lost+found']);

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
				if (entry.name.startsWith('.')) return;
				const path = folder ? `${folder}/${entry.name}` : entry.name;
				if (entry.isDirectory()) {
					if (!SYSTEM_FOLDERS.has(entry.name)) contents.folders.push(path);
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

/**
 * Opens a file below `root` for reading. Returns undefined when it is gone, or when any part of
 * the path is a symbolic link and could therefore lead outside.
 */
export async function openFile(root: string, path: string): Promise<FileHandle | undefined> {
	try {
		// Joined by hand, because join() would resolve '..'
		const expected = [await realpath(root), ...path.split('/')].join(sep);
		if ((await realpath(join(root, path))) !== expected) return undefined;
		return await open(join(root, path), constants.O_RDONLY | constants.O_NOFOLLOW);
	} catch (error) {
		if (isNotFound(error)) return undefined;
		throw error;
	}
}
