import { lstat, readdir, rename } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { AddErrorCode } from '#lib/i18n.ts';
import { nameOf, parentOf } from '#lib/paths.ts';
import { folders, models, objects } from '../db/schema.ts';
import {
	AddError,
	childPath,
	claimName,
	cleanName,
	locateFolder,
	rejectTaken,
	translate,
	type Library
} from './add.ts';
import { isBelow } from './browse.ts';
import { moveRecords } from './records.ts';
import { formatOf, isVisible, locate } from './walk.ts';

export type Kind = 'file' | 'folder';

/** Something the user has selected. The id is that of the model or the folder. */
export interface Entry {
	kind: Kind;
	id: number;
	path: string;
}

/** Looks up what is selected, leaving out what is gone. The model folder itself is never included. */
export function findEntries(
	{ db }: Pick<Library, 'db'>,
	ids: { models: number[]; folders: number[] }
): Entry[] {
	const foundFolders = db
		.select()
		.from(folders)
		.where(inArray(folders.id, ids.folders))
		.orderBy(folders.path)
		.all();
	const foundModels = db
		.select()
		.from(models)
		.where(inArray(models.id, ids.models))
		.orderBy(models.path)
		.all();
	return [
		...foundFolders
			.filter(({ path }) => path)
			.map(({ id, path }) => ({ kind: 'folder' as const, id, path })),
		...foundModels
			.filter(({ missingSince }) => !missingSince)
			.map(({ id, path }) => ({ kind: 'file' as const, id, path }))
	];
}

/** The models that are selected, alone or with their folder, and the objects they belong to */
export function modelsIn(
	{ db }: Pick<Library, 'db'>,
	entries: Entry[]
): { ids: number[]; objects: string[] } {
	const ids = new Set<number>();
	const titles = new Set<string>();
	for (const { kind, id, path } of entries) {
		const rows = db
			.select({ id: models.id, title: objects.title })
			.from(models)
			.leftJoin(objects, eq(objects.id, models.objectId))
			.where(
				and(
					isNull(models.missingSince),
					kind === 'file' ? eq(models.id, id) : isBelow(models.path, path)
				)
			)
			.all();
		for (const { id, title } of rows) {
			ids.add(id);
			if (title) titles.add(title);
		}
	}
	return { ids: [...ids], objects: [...titles] };
}

/** Where the entry is now, as an earlier change may have moved it */
export function currentPath({ db }: Pick<Library, 'db'>, { kind, id }: Entry): string {
	const row =
		kind === 'folder'
			? db.select().from(folders).where(eq(folders.id, id)).get()
			: db.select().from(models).where(eq(models.id, id)).get();
	if (!row || ('missingSince' in row && row.missingSince)) throw new AddError('gone');
	return row.path;
}

/** The absolute path of a file or folder that the app shows */
export async function locateEntry(library: Library, kind: Kind, path: string): Promise<string> {
	if (!path || !path.split('/').every(isVisible)) throw new AddError('gone');
	const located = await locate(library.modelsDir, path);
	if (!located) throw new AddError('gone');
	const stats = await lstat(located);
	if (kind === 'folder' ? !stats.isDirectory() : !stats.isFile()) throw new AddError('gone');
	return located;
}

/** What can be changed in the name of a file is everything before the extension. */
export function splitName(kind: Kind, name: string): { base: string; extension: string } {
	const extension = kind === 'file' && formatOf(name) ? extname(name) : '';
	return { base: name.slice(0, name.length - extension.length), extension };
}

export interface Failure {
	code: AddErrorCode;
	/** A name that is free */
	suggestion?: string;
}

/**
 * Runs a change for each item while no scan is looking. What goes wrong with one of them does not
 * keep the others from being changed. Returns what the user has to know about the failures.
 */
export const changeEach = <T>(
	library: Library,
	items: T[],
	work: (item: T) => Promise<unknown>
): Promise<(Failure & { item: T })[]> =>
	library.scanner.paused(async () => {
		const failures = [];
		for (const item of items) {
			try {
				await work(item);
			} catch (cause) {
				const error = translate(cause);
				if (!(error instanceof AddError)) throw error;
				if (error.cause) console.warn('Not changed:', error.cause);
				failures.push({ item, code: error.code, suggestion: error.details.suggestion });
			}
		}
		return failures;
	});

// The following functions change files and have to run inside changeEach()

/** Renames the entry and returns its new path. */
export async function renameEntry(library: Library, entry: Entry, input: string): Promise<string> {
	const path = currentPath(library, entry);
	const { extension } = splitName(entry.kind, nameOf(path));
	// The extension may be typed or left out, but not changed
	const typed = splitName(entry.kind, input.trim());
	const same = typed.extension.toLowerCase() === extension.toLowerCase();
	const base = cleanName(same ? typed.base : input);
	return move(library, entry.kind, path, childPath(parentOf(path), cleanName(base + extension)));
}

/** Moves the entry into another folder and returns its new path. */
export async function moveEntry(
	library: Library,
	entry: Entry,
	folder: string,
	{ freeName = false } = {}
): Promise<string> {
	const path = currentPath(library, entry);
	if (parentOf(path) === folder) return path;
	return move(library, entry.kind, path, childPath(folder, nameOf(path)), freeName);
}

async function move(library: Library, kind: Kind, from: string, to: string, freeName = false) {
	if (from === to) return to;
	if (kind === 'folder' && `${to}/`.startsWith(`${from}/`)) throw new AddError('intoItself');
	const source = await locateEntry(library, kind, from);
	const path = await place(library, kind, source, to, { freeName, from });
	moveRecords(library.db, kind, from, path);
	return path;
}

/** Renames `source`, an absolute path, without ever replacing anything. Returns the final path. */
export async function place(
	library: Library,
	kind: Kind,
	source: string,
	to: string,
	{ freeName = false, from }: { freeName?: boolean; from?: string } = {}
): Promise<string> {
	const folder = await locateFolder(library, parentOf(to));
	try {
		await rejectTaken(folder, nameOf(to));
		const target = join(folder, nameOf(to));
		const onlyCase = from?.toLowerCase() === to.toLowerCase();
		// Some drives take "Part" and "part" for the same name, so it cannot be claimed first. A
		// folder needs no claim, as renaming never replaces one that has anything in it.
		if (kind === 'folder' || onlyCase) await rename(source, target);
		else await claimName(source, folder, to);
		return to;
	} catch (error) {
		const suggestion = error instanceof AddError ? error.details.suggestion : undefined;
		if (!freeName || !suggestion) throw error;
		return place(library, kind, source, childPath(parentOf(to), suggestion), { freeName });
	}
}

/** Files below a folder that the app does not show, such as photos. They move along with it. */
export async function countOthers(library: Library, path: string): Promise<number> {
	const start = await locate(library.modelsDir, path);
	if (!start) return 0;
	let others = 0;
	const pending = [start];
	// Grows while it is being iterated
	for (const folder of pending) {
		const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
		for (const entry of entries) {
			if (entry.isDirectory()) pending.push(join(folder, entry.name));
			else if (!entry.isFile() || !isVisible(entry.name) || !formatOf(entry.name)) others++;
		}
	}
	return others;
}
