import { createHash } from 'node:crypto';
import { lstat, mkdir, open, readdir, rename, unlink, type FileHandle } from 'node:fs/promises';
import { extname, join } from 'node:path';
import type { AddErrorCode } from '#lib/i18n.ts';
import { nameOf, parentOf } from '#lib/paths.ts';
import type { Db } from '../db/index.ts';
import { findCopies } from './browse.ts';
import { storeFolder, storeModel } from './records.ts';
import { hasModels } from './scan.ts';
import type { Scanner } from './scanner.ts';
import { formatOf, isVisible, locate, statFile, temporaryName } from './walk.ts';

/** A reason not to add or change something that the user can understand and usually fix */
export class AddError extends Error {
	constructor(
		readonly code: AddErrorCode,
		readonly details: { suggestion?: string; copies?: string[] } = {},
		options?: ErrorOptions
	) {
		super(code, options);
	}
}

export interface Library {
	db: Db;
	modelsDir: string;
	scanner: Pick<Scanner, 'noteAdded' | 'changing' | 'paused' | 'request'>;
	maxUploadSize: number;
}

const CODES: Record<string, AddErrorCode> = {
	EACCES: 'notWritable',
	EPERM: 'notWritable',
	EROFS: 'notWritable',
	ENOSPC: 'noSpace',
	EDQUOT: 'noSpace',
	EFBIG: 'tooLarge',
	EINVAL: 'invalidName',
	ENAMETOOLONG: 'invalidName',
	ENOENT: 'folderGone',
	ENOTDIR: 'folderGone',
	EEXIST: 'exists',
	ENOTEMPTY: 'exists',
	// Across drives, only copying would work. EBUSY is the folder where another drive is mounted.
	EXDEV: 'otherDrive',
	EBUSY: 'otherDrive'
};

export function translate(cause: unknown): unknown {
	const code = CODES[(cause as NodeJS.ErrnoException)?.code ?? ''];
	return code ? new AddError(code, {}, { cause }) : cause;
}

/** Creates a folder and returns its path. */
export async function createFolder(library: Library, parent: string, name: string) {
	const path = childPath(parent, cleanName(name));
	return library.scanner.changing(async () => {
		try {
			const folder = await locateFolder(library, parent);
			await rejectTaken(folder, nameOf(path));
			await mkdir(join(folder, nameOf(path))).catch((error) => rejectExisting(error, folder, path));
		} catch (error) {
			throw translate(error);
		}
		library.scanner.noteAdded(path);
		storeFolder(library.db, path);
		return path;
	});
}

/** Finds out before the upload whether it can succeed. Returns the path the file will get. */
export async function checkUpload(library: Library, target: string, size: number) {
	const path = childPath(parentOf(target), cleanName(nameOf(target)));
	if (!formatOf(path)) throw new AddError('format');
	if (size === 0) throw new AddError('empty');
	if (size > library.maxUploadSize) throw new AddError('tooLarge');
	try {
		await rejectTaken(await locateFolder(library, parentOf(path)), nameOf(path));
	} catch (error) {
		throw translate(error);
	}
	return path;
}

export interface UploadOptions {
	/** Announced size, to notice files that arrive incomplete */
	size: number;
	/** Store the file even if its content is already in the library */
	keepCopy?: boolean;
	/** How long to wait for more data before giving up */
	idleMs?: number;
}

/**
 * Writes the body to a temporary file in the target folder and renames it once it is complete, so
 * that neither scans nor other programs ever see half a model. Returns the path of the new model.
 */
export async function storeUpload(
	library: Library,
	target: string,
	body: ReadableStream<Uint8Array>,
	{ size, keepCopy = false, idleMs = 60_000 }: UploadOptions
) {
	const path = await checkUpload(library, target, size);
	const { db, modelsDir, scanner } = library;
	let temporary: string | undefined;
	try {
		const folder = await locateFolder(library, parentOf(path));
		const file = await open((temporary = join(folder, temporaryName())), 'wx');
		let checksum;
		try {
			checksum = await receive(body, file, size, idleMs);
			await file.sync();
		} finally {
			await file.close();
		}

		if (!keepCopy) {
			const copies = await existingCopies(library, checksum);
			if (copies.length) throw new AddError('duplicate', { copies });
		}

		const complete = temporary;
		await scanner.changing(async () => {
			await claimName(complete, folder, path);
			temporary = undefined;
			const stats = await statFile(modelsDir, path);
			scanner.noteAdded(path);
			storeModel(db, storeFolder(db, parentOf(path)), path, stats, checksum);
		});
		return path;
	} catch (error) {
		throw translate(error);
	} finally {
		if (temporary) await unlink(temporary).catch(() => {});
	}
}

/** Writes everything to the file and returns the checksum. */
async function receive(
	body: ReadableStream<Uint8Array>,
	file: FileHandle,
	size: number,
	idleMs: number
): Promise<string> {
	const hash = createHash('sha256');
	const reader = body.getReader();
	let received = 0;
	for (;;) {
		const { done, value } = await readWithin(reader, idleMs);
		if (done) break;
		received += value.byteLength;
		if (received > size) break;
		hash.update(value);
		await file.writeFile(value);
	}
	if (received !== size) throw new AddError('incomplete');
	return hash.digest('hex');
}

async function readWithin(reader: ReadableStreamDefaultReader<Uint8Array>, ms: number) {
	let timer: NodeJS.Timeout | undefined;
	const idle = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new Error('No data arrived')), ms);
	});
	try {
		return await Promise.race([reader.read(), idle]);
	} catch (cause) {
		// Closes the connection if it is still open
		reader.cancel().catch(() => {});
		throw new AddError('incomplete', {}, { cause });
	} finally {
		clearTimeout(timer);
	}
}

/** Gives the finished file its name without ever replacing another file. */
export async function claimName(temporary: string, folder: string, path: string): Promise<void> {
	const target = join(folder, nameOf(path));
	// rename() would replace an existing file, and hard links do not work on every network drive.
	// So an empty file takes the name first, which fails if the name is taken.
	const placeholder = await open(target, 'wx').catch((error) =>
		rejectExisting(error, folder, path)
	);
	await placeholder.close();
	try {
		await rename(temporary, target);
	} catch (error) {
		await unlink(target).catch(() => {});
		throw error;
	}
}

async function existingCopies({ db, modelsDir }: Library, checksum: string): Promise<string[]> {
	const copies = [];
	for (const path of findCopies(db, checksum)) {
		// The last scan may be a while ago
		if (await locate(modelsDir, path)) copies.push(path);
	}
	return copies;
}

export const childPath = (parent: string, name: string) => (parent ? `${parent}/${name}` : name);

export function cleanName(name: string): string {
	// macOS may send letters and their accents separately, which would look like the same name
	const clean = name.normalize('NFC').trim();
	if (!clean || !isVisible(clean) || !clean.isWellFormed() || /[/\\\x00-\x1f\x7f]/.test(clean)) {
		throw new AddError('invalidName');
	}
	return clean;
}

/** The absolute path of a folder that the app shows and may write to */
export async function locateFolder(
	{ db, modelsDir }: Pick<Library, 'db' | 'modelsDir'>,
	path: string
): Promise<string> {
	if (path.includes('\0') || (path && !path.split('/').every(isVisible))) {
		throw new AddError('folderGone');
	}
	const folder = await locate(modelsDir, path);
	if (!folder || !(await lstat(folder)).isDirectory()) throw new AddError('folderGone');
	// The same rule as for scans: this is probably a drive that is not mounted
	if (!path && (await readdir(folder)).length === 0 && hasModels(db)) {
		throw new AddError('unavailable');
	}
	return folder;
}

export async function rejectTaken(folder: string, name: string): Promise<void> {
	const taken = new Set((await readdir(folder)).map((entry) => entry.normalize('NFC')));
	if (taken.has(name)) throw new AddError('exists', { suggestion: freeName(name, taken) });
}

/** For names that were taken in the meantime, or that only the file system considers equal */
async function rejectExisting(error: unknown, folder: string, path: string): Promise<never> {
	if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
	const taken = new Set(await readdir(folder));
	throw new AddError('exists', { suggestion: freeName(nameOf(path), taken) });
}

/** "part.stl" becomes "part (2).stl", or the next number that is free. */
function freeName(name: string, taken: Set<string>): string {
	const extension = formatOf(name) ? extname(name) : '';
	const [, base, number] = /^(.*?)(?: \((\d{1,6})\))?$/s.exec(
		name.slice(0, name.length - extension.length)
	)!;
	const lower = new Set([...taken].map((entry) => entry.toLowerCase()));
	for (let n = Number(number ?? 1) + 1; ; n++) {
		const candidate = `${base} (${n})${extension}`;
		if (!lower.has(candidate.toLowerCase())) return candidate;
	}
}
