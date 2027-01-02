import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseSearch } from '#lib/search.ts';
import { openDb, type Db } from '../db/index.ts';
import { contents, models, objectNotes, objects, tags, users } from '../db/schema.ts';
import type { Library } from './add.ts';
import { forgetMissing, listMissing } from './cleanup.ts';
import { allTags, saveMetadata, tagsOf } from './metadata.ts';
import { objectNotesOf, saveNotes, saveObjectNotes } from './notes.ts';
import {
	addToObject,
	createObject,
	dissolveObject,
	folderNameFor,
	objectPaths,
	objectTagsOf,
	removeFromObject,
	saveObject,
	setCover
} from './objects.ts';
import { changeEach, findEntries, modelsIn } from './organize.ts';
import { scanLibrary } from './scan.ts';
import { filesOf, search } from './search.ts';
import { listTrash, purge, restore, trashEntry } from './trash.ts';

let dir: string;
let root: string;
let db: Db;
let library: Library;

beforeEach(async () => {
	dir = mkdtempSync(join(tmpdir(), 'benchytheca-'));
	root = join(dir, 'models');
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
	await add('drucker/rahmen.stl', 'drucker/teile/achse.stl', 'step/rahmen.step', 'vase.3mf');
});

afterEach(() => {
	db.$client.close();
	rmSync(dir, { recursive: true });
});

const scan = () => scanLibrary({ db, root, settleMs: 0 });

async function add(...paths: string[]) {
	for (const path of paths) {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), path);
	}
	await scan();
}

const idOf = (path: string) => db.select().from(models).where(eq(models.path, path)).get()!.id;
const create = (title: string, ...paths: string[]) =>
	createObject(db, title, paths.map(idOf)) as number;
const printer = () =>
	create('Drucker', 'drucker/rahmen.stl', 'drucker/teile/achse.stl', 'step/rahmen.step');
const details = { title: '', source: '', license: '', tags: '' };
const run = (address: string, userId = 1) =>
	search(db, parseSearch(new URLSearchParams(address)), 'de', userId);
const titles = (address: string, userId = 1) =>
	run(address, userId).entries.map(({ title }) => title);
const allObjects = () => db.select().from(objects).all();
const indexed = () => db.all(sql`SELECT rowid FROM models_search WHERE rowid < 0`).length;

describe('the gallery', () => {
	it('shows an object once instead of its files', () => {
		const id = printer();
		const { total, entries } = run('sort=name');
		expect(total).toBe(2);
		expect(entries).toEqual([
			{
				kind: 'object',
				id,
				title: 'Drucker',
				folder: null,
				formats: ['step', 'stl'],
				files: 3,
				printed: 0,
				preview: null,
				tags: []
			},
			expect.objectContaining({ kind: 'model', title: 'vase.3mf', folder: '', files: 1 })
		]);
		expect(filesOf(db, id, 'de', 1).map(({ title }) => title)).toEqual([
			'achse.stl',
			'rahmen.step',
			'rahmen.stl'
		]);
	});

	it('finds objects by their own details and by those of their files', () => {
		const id = printer();
		saveObject(db, id, {
			title: 'Großer Drucker',
			source: 'printables.com/x',
			license: '',
			tags: 'Werkzeug'
		});
		saveMetadata(db, idOf('step/rahmen.step'), { ...details, title: 'Gestell', tags: 'Alu' });
		saveObjectNotes(db, 1, id, 'Mit Düse 0,6');
		saveNotes(db, 1, idOf('drucker/teile/achse.stl'), 'geschmiert');
		for (const text of [
			'gross',
			'printables',
			'werkzeug',
			'düse',
			'gestell',
			'alu',
			'geschmiert',
			'0,',
			'teile achse',
			// Each in another place
			'drucker gestell achse düse geschmiert'
		]) {
			expect(titles(`q=${text}`), text).toEqual(['Großer Drucker']);
		}
		expect(titles('q=gestell vase')).toEqual([]);
		// Notes are personal
		db.insert(users)
			.values({ id: 2, name: 'B', key: 'b', role: 'viewer', passwordHash: 'x' })
			.run();
		expect(titles('q=düse', 2)).toEqual([]);
		expect(titles('q=geschmiert', 2)).toEqual([]);
		expect(titles('q=alu', 2)).toEqual(['Großer Drucker']);
	});

	it('filters by folder, format and tags', () => {
		const id = printer();
		saveObject(db, id, { ...details, title: 'Drucker', tags: 'A' });
		saveMetadata(db, idOf('step/rahmen.step'), { ...details, tags: 'B, A' });
		saveMetadata(db, idOf('vase.3mf'), { ...details, tags: 'a' });
		for (const address of ['in=step', 'in=drucker/teile', 'format=step', 'tag=A&tag=b', 'tag=b']) {
			expect(titles(address), address).toEqual(['Drucker']);
		}
		// One file has to fulfill both
		expect(titles('in=step&format=stl')).toEqual([]);
		// Counted like in the gallery
		expect(allTags(db)).toEqual([
			{ name: 'A', count: 2 },
			{ name: 'B', count: 1 }
		]);
		expect(run('tag=A').total).toBe(2);
	});

	it('sorts objects among the models', async () => {
		const id = create('Mitte', 'drucker/rahmen.stl', 'drucker/teile/achse.stl');
		saveMetadata(db, idOf('vase.3mf'), { ...details, title: 'Zuletzt' });
		saveMetadata(db, idOf('step/rahmen.step'), { ...details, title: 'Anfang' });
		expect(titles('sort=name')).toEqual(['Anfang', 'Mitte', 'Zuletzt']);
		// Together, the files of the object are the largest
		expect(titles('sort=size')[0]).toBe('Mitte');
		db.run(sql`UPDATE models SET created_at = id * 1000`);
		db.run(sql`UPDATE models SET created_at = 99000 WHERE path = 'drucker/rahmen.stl'`);
		expect(titles('sort=newest')[0]).toBe('Mitte');
		// A title counts more than the name of a folder
		await add('mitte/x.stl');
		expect(titles('q=mitte')).toEqual(['Mitte', 'x.stl']);
		expect(id).toBeGreaterThan(0);
	});

	it('shows the chosen cover, or the first preview', () => {
		const id = printer();
		const preview = () => run('q=drucker').entries[0].preview;
		const give = (path: string) => {
			const { checksum } = db.select().from(models).where(eq(models.path, path)).get()!;
			db.insert(contents).values({ checksum, preview: 'png' }).run();
			return `/previews/${checksum}`;
		};
		const axis = give('drucker/teile/achse.stl');
		const step = give('step/rahmen.step');
		expect(preview()).toBe(axis);
		setCover(db, id, idOf('step/rahmen.step'));
		expect(preview()).toBe(step);
		// Belongs to something else
		setCover(db, id, idOf('vase.3mf'));
		expect(preview()).toBe(axis);
		// Has no preview
		setCover(db, id, idOf('drucker/rahmen.stl'));
		expect(preview()).toBe(axis);
		setCover(db, id, idOf('step/rahmen.step'));
		removeFromObject(db, id, [idOf('step/rahmen.step')]);
		expect(allObjects()[0].coverId).toBeNull();
		expect(preview()).toBe(axis);
	});
});

describe('grouping', () => {
	it('selects all models of a folder', async () => {
		const first = create('Alt', 'drucker/rahmen.stl');
		await add('drucker/weg.stl');
		rmSync(join(root, 'drucker/weg.stl'));
		await scan();
		const folder = db.get<{ id: number }>(sql`SELECT id FROM folders WHERE path = 'drucker'`)!.id;
		const entries = findEntries(library, {
			models: [idOf('drucker/rahmen.stl')],
			folders: [folder]
		});
		const { ids, objects } = modelsIn(library, entries);
		expect(ids.sort()).toEqual(
			[idOf('drucker/rahmen.stl'), idOf('drucker/teile/achse.stl')].sort()
		);
		expect(objects).toEqual(['Alt']);
		expect(first).toBeGreaterThan(0);
	});

	it('needs a title', () => {
		expect(createObject(db, ' ', [idOf('vase.3mf')])).toBe('titleMissing');
		expect(createObject(db, 'x'.repeat(201), [idOf('vase.3mf')])).toBe('tooLong');
		expect(allObjects()).toEqual([]);
		const id = printer();
		expect(saveObject(db, id, details)).toBe('titleMissing');
		expect(saveObject(db, id, { ...details, title: 'X', source: 'unsinn' })).toBe('invalidSource');
		expect(allObjects()).toMatchObject([{ title: 'Drucker' }]);
	});

	it('keeps each model in one object at most', () => {
		const first = printer();
		const second = create('Rahmen', 'drucker/rahmen.stl', 'step/rahmen.step');
		expect(filesOf(db, first, 'de', 1).map(({ title }) => title)).toEqual(['achse.stl']);
		expect(filesOf(db, second, 'de', 1)).toHaveLength(2);
		// The first one has nothing left
		addToObject(db, second, [idOf('drucker/teile/achse.stl')]);
		expect(allObjects().map(({ id }) => id)).toEqual([second]);
		expect(indexed()).toBe(1);
		// Only its own files can be taken out
		const other = create('Vase', 'vase.3mf');
		removeFromObject(db, second, [idOf('vase.3mf'), idOf('drucker/rahmen.stl'), 999]);
		expect(filesOf(db, other, 'de', 1)).toHaveLength(1);
		expect(filesOf(db, second, 'de', 1)).toHaveLength(2);
	});

	it('leaves the files alone when it is dissolved', () => {
		const id = printer();
		saveObject(db, id, { ...details, title: 'Drucker', tags: 'Nur hier, Beide' });
		saveObjectNotes(db, 1, id, 'Notiz');
		const model = idOf('step/rahmen.step');
		saveMetadata(db, model, { ...details, title: 'Gestell', tags: 'Beide' });
		dissolveObject(db, id);
		expect(titles('sort=name')).toEqual(['achse.stl', 'Gestell', 'rahmen.stl', 'vase.3mf']);
		expect(tagsOf(db, [model]).get(model)).toEqual(['Beide']);
		expect(db.select({ name: tags.name }).from(tags).all()).toEqual([{ name: 'Beide' }]);
		expect(db.select().from(objectNotes).all()).toEqual([]);
		expect(db.all(sql`SELECT rowid FROM object_notes_search`)).toEqual([]);
		expect(indexed()).toBe(0);
	});

	it('keeps tags that only an object has', () => {
		const id = printer();
		saveObject(db, id, { ...details, title: 'Drucker', tags: 'Werkzeug' });
		saveMetadata(db, idOf('vase.3mf'), { ...details, tags: 'x' });
		saveMetadata(db, idOf('vase.3mf'), details);
		expect(objectTagsOf(db, [id]).get(id)).toEqual(['Werkzeug']);
		expect(allTags(db)).toEqual([{ name: 'Werkzeug', count: 1 }]);
	});
});

describe('when files change', () => {
	const files = (id: number) => filesOf(db, id, 'de', 1).map(({ title }) => title);
	const trashFile = async (path: string) => {
		const entries = findEntries(library, { models: [idOf(path)], folders: [] });
		expect(await changeEach(library, entries, (entry) => trashEntry(library, entry, 1))).toEqual(
			[]
		);
	};

	it('follows files that were moved outside the app', async () => {
		const id = printer();
		renameSync(join(root, 'drucker'), join(root, 'neu'));
		await scan();
		expect(files(id)).toHaveLength(3);
		expect(objectPaths(db, id).paths).toContain('neu/rahmen.stl');
	});

	it('comes back from the trash with its files', async () => {
		const id = create('Vase', 'vase.3mf');
		saveObject(db, id, { ...details, title: 'Vase', tags: 'Deko' });
		saveObjectNotes(db, 1, id, 'Notiz');
		await trashFile('vase.3mf');
		expect(titles('q=vase')).toEqual([]);
		expect(allTags(db)).toEqual([]);
		const [entry] = listTrash(db);
		await changeEach(library, [entry], () => restore(library, entry.id));
		expect(titles('q=notiz')).toEqual(['Vase']);

		// Gone for good
		await trashFile('vase.3mf');
		const [last] = listTrash(db);
		await changeEach(library, [last], () => purge(library, last.id));
		expect(allObjects()).toEqual([]);
		expect(indexed()).toBe(0);
		expect(db.select().from(tags).all()).toEqual([]);
		expect(objectNotesOf(db, 1, id)).toBe('');
	});

	it('disappears with its last missing file', async () => {
		const id = create('Vase', 'vase.3mf');
		const model = idOf('vase.3mf');
		rmSync(join(root, 'vase.3mf'));
		await scan();
		expect(listMissing(db, 1).entries).toMatchObject([{ id: model, described: true }]);
		expect(allObjects()).toMatchObject([{ id }]);
		forgetMissing(db, [model]);
		expect(allObjects()).toEqual([]);
	});
});

describe('the ZIP', () => {
	it('keeps the folders below the common one', () => {
		expect(objectPaths(db, printer())).toEqual({
			paths: ['drucker/rahmen.stl', 'drucker/teile/achse.stl', 'step/rahmen.step'],
			folder: ''
		});
		const id = create('Teil', 'drucker/rahmen.stl', 'drucker/teile/achse.stl');
		expect(objectPaths(db, id).folder).toBe('drucker');
		expect(objectPaths(db, create('Eins', 'drucker/teile/achse.stl')).folder).toBe('drucker/teile');
	});

	it('gets a name that every system accepts', () => {
		expect(folderNameFor('Größe: 3/4"')).toBe('Größe_ 3_4_');
		expect(folderNameFor('../..')).toBe('_');
		expect(folderNameFor(' ... ')).toBe('object');
	});
});
