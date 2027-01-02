import {
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSearch } from '#lib/search.ts';
import { openDb, type Db } from '../db/index.ts';
import { folders, models, notes, tags, trash, users } from '../db/schema.ts';
import { createFolder, storeUpload, type Library } from './add.ts';
import { viewFolder } from './browse.ts';
import { countIssues, forgetMissing, listMissing } from './cleanup.ts';
import { saveMetadata, tagsOf } from './metadata.ts';
import { notesOf, saveNotes } from './notes.ts';
import {
	changeEach,
	countOthers,
	findEntries,
	moveEntry,
	renameEntry,
	type Entry
} from './organize.ts';
import { scanLibrary } from './scan.ts';
import { Scanner } from './scanner.ts';
import { search } from './search.ts';
import {
	listTrash,
	originalPath,
	purge,
	purgeExpired,
	restore,
	trashCopy,
	trashEntry
} from './trash.ts';

let dir: string;
let root: string;
let db: Db;
let library: Library;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'benchytheca-'));
	root = join(dir, 'models');
	mkdirSync(root);
	db = openDb(join(dir, 'data'));
	library = {
		db,
		modelsDir: root,
		maxUploadSize: 1000,
		scanner: {
			noteAdded() {},
			changing: (work) => work(),
			paused: (work) => work(),
			request() {}
		}
	};
});

afterEach(() => {
	vi.restoreAllMocks();
	db.$client.close();
	rmSync(dir, { recursive: true });
});

function write(files: Record<string, string>): void {
	for (const [path, content] of Object.entries(files)) {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), content);
	}
}

const scan = () => scanLibrary({ db, root, settleMs: 0 });

async function add(files: Record<string, string>) {
	write(files);
	await scan();
}

/** Everything in the model folder: files with their content, folders with null. */
function disk(): Record<string, string | null> {
	const result: Record<string, string | null> = {};
	for (const entry of readdirSync(root, { recursive: true }) as string[]) {
		const path = entry.replace(/^(\.benchytheca-trash\/)[0-9a-f-]{36}/, '$1*');
		if (path === '.benchytheca-trash' || path === '.benchytheca-trash/*') continue;
		const stats = lstatSync(join(root, entry));
		if (stats.isSymbolicLink()) result[path] = '(link)';
		else result[path] = stats.isDirectory() ? null : readFileSync(join(root, entry), 'utf8');
	}
	return result;
}

const present = () =>
	db
		.select()
		.from(models)
		.where(sql`missing_since IS NULL`)
		.orderBy(models.path)
		.all();
const paths = () => present().map(({ path }) => path);
const folderPaths = () =>
	db
		.select()
		.from(folders)
		.orderBy(folders.path)
		.all()
		.map(({ path }) => path);

/** What the app shows must be what a fresh look at the disk would find. */
async function expectInSync() {
	const before = [present(), db.select().from(folders).orderBy(folders.path).all()];
	expect(await scan()).toEqual({
		added: 0,
		moved: 0,
		changed: 0,
		missing: 0,
		unreadable: 0,
		unsettled: 0
	});
	expect([present(), db.select().from(folders).orderBy(folders.path).all()]).toEqual(before);
}

function file(path: string): Entry {
	const [entry] = findEntries(library, {
		models: present()
			.filter((model) => model.path === path)
			.map(({ id }) => id),
		folders: []
	});
	return entry;
}

function folder(path: string): Entry {
	const { id } = db
		.select()
		.from(folders)
		.where(sql`path = ${path}`)
		.get()!;
	return { kind: 'folder', id, path };
}

const rename = (entry: Entry, name: string) =>
	changeEach(library, [entry], () => renameEntry(library, entry, name));
const move = (entry: Entry, target: string, options = {}) =>
	changeEach(library, [entry], () => moveEntry(library, entry, target, options));
const remove = (entry: Entry) => changeEach(library, [entry], () => trashEntry(library, entry, 1));
const putBack = (options = {}) =>
	changeEach(library, listTrash(db), ({ id }) => restore(library, id, options));
const purgeAll = () => changeEach(library, listTrash(db), ({ id }) => purge(library, id));

function describeModel(path: string): number {
	const { id } = file(path);
	saveMetadata(db, id, { title: 'Titel', source: 'example.com', license: 'CC0', tags: 'Tag' });
	saveNotes(db, 1, id, 'Notiz');
	return id;
}

/** Everything that was entered by hand is still there, and the model can be found by it. */
function expectDescribed(id: number, path: string) {
	const model = present().find((model) => model.id === id);
	expect(model).toMatchObject({ path, title: 'Titel', license: 'CC0', trashId: null });
	expect(tagsOf(db, [id]).get(id)).toEqual(['Tag']);
	expect(notesOf(db, 1, id)).toBe('Notiz');
	for (const text of ['Titel Notiz', path]) {
		const query = parseSearch(new URLSearchParams({ q: text }));
		expect(search(db, query, 'de', 1).entries.map(({ id }) => id)).toEqual([id]);
	}
}

describe('renaming', () => {
	it('keeps the extension and everything that was entered', async () => {
		await add({ 'box/Teil.STL': 'a', 'box/notiz.txt': 'n' });
		const id = describeModel('box/Teil.STL');
		expect(await rename(file('box/Teil.STL'), ' Größer.v2 '.normalize('NFD'))).toEqual([]);
		expect(disk()).toEqual({ box: null, 'box/Größer.v2.STL': 'a', 'box/notiz.txt': 'n' });
		expectDescribed(id, 'box/Größer.v2.STL');
		await rename(file('box/Größer.v2.STL'), 'x.stl');
		expect(paths()).toEqual(['box/x.STL']);
		await rename(file('box/x.STL'), 'x.step');
		expect(paths()).toEqual(['box/x.step.STL']);
		await expectInSync();
	});

	it('takes everything in a folder along', async () => {
		await add({ 'a/b/teil.stl': '1', 'a/foto.jpg': 'f', 'ab/x.stl': '2', 'a/.h': 'h' });
		mkdirSync(join(root, 'a/leer'));
		await scan();
		const id = describeModel('a/b/teil.stl');
		const { id: folderId } = folder('a');
		expect(await rename(folder('a'), 'neu')).toEqual([]);
		expect(disk()).toEqual({
			ab: null,
			'ab/x.stl': '2',
			neu: null,
			'neu/.h': 'h',
			'neu/b': null,
			'neu/b/teil.stl': '1',
			'neu/foto.jpg': 'f',
			'neu/leer': null
		});
		expect(folder('neu').id).toBe(folderId);
		expect(folderPaths()).toEqual(['', 'ab', 'neu', 'neu/b', 'neu/leer']);
		expectDescribed(id, 'neu/b/teil.stl');
		await expectInSync();
	});

	it('never replaces anything', async () => {
		await add({ 'a.stl': 'a', 'b.stl': 'b', 'c/x.stl': 'x', 'd/y.stl': 'y' });
		const before = disk();
		expect(await rename(file('a.stl'), 'b')).toMatchObject([
			{ code: 'exists', suggestion: 'b (2).stl' }
		]);
		expect(await rename(folder('c'), 'd')).toMatchObject([{ code: 'exists', suggestion: 'd (2)' }]);
		expect(disk()).toEqual(before);
		await rename(file('a.stl'), 'a');
		await rename(file('a.stl'), 'A');
		expect(paths()).toEqual(['A.stl', 'b.stl', 'c/x.stl', 'd/y.stl']);
		await expectInSync();
	});

	it('refuses names that lead elsewhere or hide the file', async () => {
		await add({ 'a/a.stl': 'a' });
		const before = disk();
		for (const name of ['', ' ', '.', '..', '../b', '/b', 'x/y', 'x\\y', '.b', '.stl', 'x\0']) {
			expect(await rename(file('a/a.stl'), name), name).toMatchObject([{ code: 'invalidName' }]);
			if (name === '.stl') continue;
			expect(await rename(folder('a'), name), name).toMatchObject([{ code: 'invalidName' }]);
		}
		expect(await rename(folder('a'), '@eaDir')).toMatchObject([{ code: 'invalidName' }]);
		expect(await rename(file('a/a.stl'), 'x'.repeat(300))).toMatchObject([{ code: 'invalidName' }]);
		expect(disk()).toEqual(before);
	});
});

describe('moving', () => {
	it('works for files and folders', async () => {
		await add({ 'a/teil.stl': '1', 'b/c/x.stl': '2' });
		const id = describeModel('a/teil.stl');
		expect(await move(file('a/teil.stl'), 'b')).toEqual([]);
		expectDescribed(id, 'b/teil.stl');
		expect(await move(folder('b'), 'a')).toEqual([]);
		expect(await move(folder('a/b/c'), '')).toEqual([]);
		expect(disk()).toEqual({
			a: null,
			'a/b': null,
			'a/b/teil.stl': '1',
			c: null,
			'c/x.stl': '2'
		});
		expectDescribed(id, 'a/b/teil.stl');
		// Already there
		expect(await move(folder('a/b'), 'a')).toEqual([]);
		await expectInSync();
	});

	it('moves what it can and reports the rest', async () => {
		await add({ 'a/1.stl': '1', 'a/2.stl': '2', 'b/1.stl': 'anders' });
		const entries = [file('a/1.stl'), file('a/2.stl')];
		const failures = await changeEach(library, entries, (entry) => moveEntry(library, entry, 'b'));
		expect(failures).toMatchObject([
			{ item: { path: 'a/1.stl' }, code: 'exists', suggestion: '1 (2).stl' }
		]);
		expect(await move(file('a/1.stl'), 'b', { freeName: true })).toEqual([]);
		expect(disk()).toEqual({
			a: null,
			b: null,
			'b/1 (2).stl': '1',
			'b/1.stl': 'anders',
			'b/2.stl': '2'
		});
		await expectInSync();
	});

	it('refuses impossible targets', async () => {
		await add({ 'a/b/x.stl': 'x', 'y.stl': 'y' });
		mkdirSync(join(dir, 'draußen'));
		symlinkSync(join(dir, 'draußen'), join(root, 'link'));
		const before = disk();
		expect(await move(folder('a'), 'a/b')).toMatchObject([{ code: 'intoItself' }]);
		expect(await move(folder('a'), 'a')).toMatchObject([{ code: 'intoItself' }]);
		for (const target of [
			'link',
			'..',
			'../draußen',
			'a/..',
			'.versteckt',
			'gibtsnicht',
			'y.stl'
		]) {
			expect(await move(file('y.stl'), target), target).toMatchObject([{ code: 'folderGone' }]);
		}
		expect(readdirSync(join(dir, 'draußen'))).toEqual([]);
		expect(paths()).toEqual(['a/b/x.stl', 'y.stl']);
		expect(disk()).toEqual(before);
	});

	it('notices when something is gone or not what it was', async () => {
		await add({ 'a.stl': 'a', 'b.stl': 'b', 'c/x.stl': 'x' });
		const [a, b, c] = [file('a.stl'), file('b.stl'), folder('c')];
		rmSync(join(root, 'a.stl'));
		rmSync(join(root, 'b.stl'));
		symlinkSync(join(root, 'c/x.stl'), join(root, 'b.stl'));
		for (const entry of [a, b]) {
			expect(await rename(entry, 'neu')).toMatchObject([{ code: 'gone' }]);
			expect(await remove(entry)).toMatchObject([{ code: 'gone' }]);
		}
		rmSync(join(root, 'c'), { recursive: true });
		await scan();
		expect(await rename(c, 'neu')).toMatchObject([{ code: 'gone' }]);
		expect(listTrash(db)).toEqual([]);
	});

	it('takes the place of files that are missing, which keep their details', async () => {
		await add({ 'a/x.stl': 'alt', 'b/x.stl': 'neu', 'b/y.stl': 'y' });
		const old = describeModel('a/x.stl');
		rmSync(join(root, 'a/x.stl'));
		await scan();
		expect(await move(file('b/x.stl'), 'a')).toEqual([]);
		expect(listMissing(db, 1).entries).toMatchObject([{ id: old, path: 'a/x.stl' }]);
		await expectInSync();

		// Not noticed by a scan yet
		rmSync(join(root, 'a/x.stl'));
		expect(await move(file('b/y.stl'), 'a')).toEqual([]);
		expect(await rename(file('a/y.stl'), 'x')).toEqual([]);
		expect(paths()).toEqual(['a/x.stl']);

		// The old file turns up again somewhere else
		await add({ 'c/wieder da.stl': 'alt' });
		expectDescribed(old, 'c/wieder da.stl');
	});

	it('explains other drives', async () => {
		await add({ 'a.stl': 'a', 'b/x.stl': 'x' });
		// /dev/shm is usually another file system than the one for temporary files
		const other = '/dev/shm';
		if (!existsSync(other) || lstatSync(other).dev === lstatSync(root).dev) return;
		const shm = mkdtempSync(join(other, 'benchytheca-'));
		try {
			writeFileSync(join(shm, 'a.stl'), 'a');
			// Renaming across file systems is what fails, wherever the source is
			const { place } = await import('./organize.ts');
			const { translate } = await import('./add.ts');
			const error = await place(library, 'file', join(shm, 'a.stl'), 'b/neu.stl').catch(translate);
			expect(error).toMatchObject({ code: 'otherDrive' });
			// The name that was claimed is free again
			expect(readdirSync(join(root, 'b'))).toEqual(['x.stl']);
		} finally {
			rmSync(shm, { recursive: true });
		}
	});
});

describe('the trash', () => {
	it('gives files back as they were', async () => {
		await add({ 'a/teil.stl': '1', 'a/x.stl': '2' });
		const id = describeModel('a/teil.stl');
		const before = disk();
		expect(await remove(file('a/teil.stl'))).toEqual([]);
		expect(disk()).toEqual({
			'.benchytheca-trash/*/teil.stl': '1',
			a: null,
			'a/x.stl': '2'
		});
		expect(paths()).toEqual(['a/x.stl']);
		expect(listTrash(db)).toMatchObject([
			{ path: 'a/teil.stl', kind: 'file', deletedBy: 'admin', models: 1 }
		]);
		const model = db
			.select()
			.from(models)
			.where(sql`id = ${id}`)
			.get()!;
		expect(originalPath(db, model)).toBe('a/teil.stl');
		// It is not one of the missing files, and not in its folder
		expect(countIssues(db)).toEqual({ missing: 0, duplicates: 0, trash: 1 });
		expect(listMissing(db, 1).entries).toEqual([]);
		forgetMissing(db, [id]);
		expect(viewFolder(db, 'a', 'de')!.models).toHaveLength(1);
		const query = parseSearch(new URLSearchParams({ q: 'Titel' }));
		expect(search(db, query, 'de', 1).total).toBe(0);
		await expectInSync();

		expect(await putBack()).toEqual([]);
		expect(disk()).toEqual(before);
		expect(readdirSync(join(root, '.benchytheca-trash'))).toEqual([]);
		expectDescribed(id, 'a/teil.stl');
		expect(listTrash(db)).toEqual([]);
		await expectInSync();
	});

	it('gives whole folders back, even if the one above is gone', async () => {
		await add({ 'a/b/c/teil.stl': '1', 'a/b/foto.jpg': 'f', 'a/b/weg.stl': '2' });
		rmSync(join(root, 'a/b/weg.stl'));
		await scan();
		const id = describeModel('a/b/c/teil.stl');
		const before = disk();
		expect(await countOthers(library, 'a/b')).toBe(1);
		expect(await remove(folder('a/b'))).toEqual([]);
		expect(folderPaths()).toEqual(['', 'a']);
		expect(listTrash(db)).toMatchObject([{ path: 'a/b', kind: 'folder', models: 1 }]);
		expect(countIssues(db).missing).toBe(1);
		rmSync(join(root, 'a'), { recursive: true });
		await scan();

		expect(await putBack()).toEqual([]);
		expect(disk()).toEqual(before);
		expectDescribed(id, 'a/b/c/teil.stl');
		expect(folderPaths()).toEqual(['', 'a', 'a/b', 'a/b/c']);
		await expectInSync();
	});

	it('does not replace what has taken the place', async () => {
		await add({ 'a.stl': 'alt', 'b.stl': 'b' });
		const id = describeModel('a.stl');
		await remove(file('a.stl'));
		await add({ 'a.stl': 'neu' });
		expect(await putBack()).toMatchObject([{ code: 'exists', suggestion: 'a (2).stl' }]);
		expect(listTrash(db)).toHaveLength(1);
		expect(await putBack({ freeName: true })).toEqual([]);
		expect(disk()).toEqual({ 'a (2).stl': 'alt', 'a.stl': 'neu', 'b.stl': 'b' });
		expectDescribed(id, 'a (2).stl');
		await expectInSync();
	});

	it('does not mix up the same file when it is added again', async () => {
		await add({ 'a.stl': 'a', 'b.stl': 'b' });
		const id = describeModel('a.stl');
		await remove(file('a.stl'));
		await add({ 'a.stl': 'a' });
		expect(file('a.stl').id).not.toBe(id);
		await remove(file('a.stl'));
		expect(await putBack({ freeName: true })).toEqual([]);
		expect(paths()).toEqual(['a (2).stl', 'a.stl', 'b.stl']);
	});

	it('can be emptied', async () => {
		await add({ 'a/x.stl': 'x', 'a/y.stl': 'y', 'b.stl': 'b' });
		describeModel('a/x.stl');
		mkdirSync(join(dir, 'draußen'));
		writeFileSync(join(dir, 'draußen/wichtig.txt'), '!');
		symlinkSync(join(dir, 'draußen'), join(root, 'a/link'));
		await remove(folder('a'));
		expect(await purgeAll()).toEqual([]);
		expect(disk()).toEqual({ 'b.stl': 'b' });
		expect(readdirSync(join(dir, 'draußen'))).toEqual(['wichtig.txt']);
		for (const table of [trash, tags, notes]) expect(db.select().from(table).all()).toEqual([]);
		expect(db.select().from(models).all()).toHaveLength(1);
		expect(db.get(sql`SELECT count(*) AS n FROM models_search`)).toEqual({ n: 1 });
		await remove(file('b.stl'));
		await purgeAll();
		// Still not taken for a drive that is not mounted
		expect(await scan()).toMatchObject({ missing: 0 });
	});

	it('forgets after 30 days', async () => {
		await add({ 'a.stl': 'a', 'b.stl': 'b', 'c.stl': 'c' });
		await remove(file('a.stl'));
		await remove(file('b.stl'));
		const day = 24 * 60 * 60_000;
		db.run(sql`UPDATE trash SET deleted_at = ${Date.now() - 31 * day} WHERE path = 'a.stl'`);
		db.run(sql`UPDATE trash SET deleted_at = ${Date.now() - 29 * day} WHERE path = 'b.stl'`);
		await purgeExpired(db, root);
		expect(listTrash(db).map(({ path }) => path)).toEqual(['b.stl']);
		expect(disk()).toEqual({ '.benchytheca-trash/*/b.stl': 'b', 'c.stl': 'c' });
	});

	it('keeps the details when the drive is not mounted', async () => {
		await add({ 'a.stl': 'a', 'b.stl': 'b' });
		await remove(file('a.stl'));
		rmSync(root, { recursive: true });
		mkdirSync(root);
		expect(await purgeAll()).toMatchObject([{ code: 'unavailable' }]);
		expect(await putBack()).toMatchObject([{ code: 'notInTrash' }]);
		expect(listTrash(db)).toHaveLength(1);
		expect(db.select().from(models).all()).toHaveLength(2);
	});

	it('is not fooled by a symbolic link', async () => {
		await add({ 'a.stl': 'a' });
		mkdirSync(join(dir, 'draußen'));
		symlinkSync(join(dir, 'draußen'), join(root, '.benchytheca-trash'));
		expect(await remove(file('a.stl'))).toMatchObject([{ code: 'notWritable' }]);
		expect(readdirSync(join(dir, 'draußen'))).toEqual([]);
		expect(listTrash(db)).toEqual([]);
	});

	it('remembers what a removed user has deleted', async () => {
		db.insert(users)
			.values({ id: 2, name: 'B', key: 'b', role: 'editor', passwordHash: 'x' })
			.run();
		await add({ 'a.stl': 'a' });
		const entry = file('a.stl');
		await changeEach(library, [entry], () => trashEntry(library, entry, 2));
		db.delete(users)
			.where(sql`id = 2`)
			.run();
		expect(listTrash(db)).toMatchObject([{ path: 'a.stl', deletedBy: null }]);
	});

	it('keeps the last copy', async () => {
		await add({ 'a.stl': 'gleich', 'b.stl': 'gleich', 'c.stl': 'gleich', 'd.stl': 'd' });
		const copies = ['a.stl', 'b.stl', 'c.stl'].map(file);
		// Gone since the last scan, so it does not count
		rmSync(join(root, 'c.stl'));
		const failures = await changeEach(library, copies.slice(0, 2), (entry) =>
			trashCopy(library, entry, 1)
		);
		expect(failures).toMatchObject([{ item: { path: 'b.stl' }, code: 'lastCopy' }]);
		expect(disk()).toEqual({
			'.benchytheca-trash/*/a.stl': 'gleich',
			'b.stl': 'gleich',
			'd.stl': 'd'
		});
	});
});

describe('selection', () => {
	it('leaves out the model folder and what is gone', async () => {
		await add({ 'a/x.stl': 'x', 'y.stl': 'y' });
		const y = file('y.stl').id;
		await remove(file('y.stl'));
		const ids = {
			models: [file('a/x.stl').id, y, 999, NaN],
			folders: [folder('').id, folder('a').id]
		};
		expect(findEntries(library, ids).map(({ path }) => path)).toEqual(['a', 'a/x.stl']);
	});
});

describe('together with a real scanner', () => {
	it('survives changes, uploads and scans all at once', async () => {
		vi.spyOn(console, 'log').mockImplementation(() => {});
		const scanner = new Scanner(db, root, join(dir, 'data'), 0);
		library.scanner = scanner;
		const files = Object.fromEntries(
			Array.from({ length: 200 }, (_, n) => [`f${n % 10}/${n}.stl`, `Inhalt ${n}`])
		);
		write(files);
		scanner.request();
		await vi.waitFor(() => expect(scanner.status().running).toBe(false), { timeout: 10_000 });
		const ids = new Map(present().map(({ id, checksum }) => [checksum, id]));
		expect(ids.size).toBe(200);

		const upload = (path: string) => {
			const body = new Blob([path]);
			return storeUpload(library, path, body.stream(), { size: body.size });
		};
		const work: Promise<unknown>[] = [];
		for (let n = 0; n < 10; n++) {
			scanner.request();
			work.push(rename(folder(`f${n}`), `neu${n}`));
			scanner.request();
			work.push(createFolder(library, '', `leer${n}`), upload(`hoch${n}.stl`));
			// Gives the scan some time to get somewhere
			await new Promise((resolve) => setTimeout(resolve, n * 2));
			work.push(move(file(`neu${n}/${n}.stl`) ?? file(`f${n}/${n}.stl`), ''));
			work.push(remove(file(`neu${n}/${n + 10}.stl`) ?? file(`f${n}/${n + 10}.stl`)));
		}
		expect((await Promise.all(work)).flat().filter((x) => typeof x === 'object')).toEqual([]);
		work.length = 0;
		await putBack();
		await vi.waitFor(() => expect(scanner.status().running).toBe(false), { timeout: 10_000 });
		scanner.stop();

		const expected = [
			...Object.keys(files).map((path) => {
				const n = Number(path.match(/(\d+)\.stl/)![1]);
				return n < 10 ? `${n}.stl` : path.replace('f', 'neu');
			}),
			...Array.from({ length: 10 }, (_, n) => `hoch${n}.stl`)
		].sort();
		expect(paths().sort()).toEqual(expected);
		// Nobody has lost their details, and nothing is left behind as missing
		for (const { id, checksum } of present()) expect(ids.get(checksum) ?? id).toBe(id);
		expect(db.select().from(models).all()).toHaveLength(210);
		await expectInSync();
	}, 30_000);
});
