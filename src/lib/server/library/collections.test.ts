import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { parseSearch } from '#lib/search.ts';
import { openDb, type Db } from '../db/index.ts';
import { collectionItems, collections, models, users } from '../db/schema.ts';
import type { Library } from './add.ts';
import { forgetMissing, listMissing } from './cleanup.ts';
import {
	addItems,
	collectionsOf,
	createCollection,
	deleteCollection,
	entriesOf,
	findCollection,
	listCollections,
	removeItems,
	saveCollection,
	setCollections
} from './collections.ts';
import { createObject, dissolveObject } from './objects.ts';
import { changeEach, findEntries } from './organize.ts';
import { scanLibrary } from './scan.ts';
import { search } from './search.ts';
import { listTrash, restore, trashEntry } from './trash.ts';

let dir: string;
let root: string;
let db: Db;

const scan = () => scanLibrary({ db, root, settleMs: 0 });

beforeEach(async () => {
	dir = mkdtempSync(join(tmpdir(), 'benchytheca-'));
	root = join(dir, 'models');
	db = openDb(join(dir, 'data'));
	for (const path of ['a.stl', 'b.stl', 'teile/c.stl', 'teile/d.3mf']) {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), path);
	}
	await scan();
	db.insert(users).values({ id: 2, name: 'B', key: 'b', role: 'viewer', passwordHash: 'x' }).run();
});

afterEach(() => {
	db.$client.close();
	rmSync(dir, { recursive: true });
});

const idOf = (path: string) => db.select().from(models).where(eq(models.path, path)).get()!.id;
const create = (name: string, userId = 1) =>
	createCollection(db, userId, { name, description: '' }) as number;
const titles = (id: number) =>
	entriesOf(db, { id, userId: 1 }, 'de', 1).entries.map(({ title }) => title);
const found = (address: string, userId = 1) =>
	search(db, parseSearch(new URLSearchParams(address)), 'de', userId)
		.entries.map(({ title }) => title)
		.sort();
const items = () => db.select().from(collectionItems).all();

it('checks names, which each user can use once', () => {
	const id = createCollection(db, 1, { name: '  Zum   Drucken ', description: ' x\r\ny ' });
	expect(findCollection(db, 1, id as number)).toMatchObject({
		name: 'Zum Drucken',
		description: 'x\ny'
	});
	const attempt = (name: string, description = '', userId = 1) =>
		createCollection(db, userId, { name, description });
	expect(attempt('zum drucken')).toBe('nameTaken');
	expect(attempt(' ')).toBe('nameMissing');
	expect(attempt('x'.repeat(101))).toBe('tooLong');
	expect(attempt('x', 'x'.repeat(2001))).toBe('tooLong');
	expect(attempt('Zum Drucken', '', 2)).toBeTypeOf('number');

	const other = findCollection(db, 1, create('Anderes'))!;
	expect(saveCollection(db, other, { name: 'ZUM drucken', description: '' })).toBe('nameTaken');
	// Only the spelling of its own name
	expect(saveCollection(db, other, { name: 'ANDERES', description: 'z' })).toBeUndefined();
	expect(listCollections(db, 1, 'de').map(({ name }) => name)).toEqual(['ANDERES', 'Zum Drucken']);
});

it('holds models and objects, each once', () => {
	const id = create('Liste');
	const object = createObject(db, 'Objekt', [idOf('teile/c.stl'), idOf('teile/d.3mf')]) as number;
	addItems(db, id, 'model', [idOf('b.stl'), idOf('a.stl')]);
	addItems(db, id, 'model', [idOf('a.stl')]);
	addItems(db, id, 'object', [object]);
	expect(titles(id)).toEqual(['a.stl', 'b.stl', 'Objekt']);
	expect(listCollections(db, 1, 'de')).toMatchObject([{ count: 3 }]);

	removeItems(db, id, 'model', [idOf('a.stl')]);
	// Not in there, even if a model has the same id
	removeItems(db, id, 'object', [idOf('b.stl') + 100]);
	expect(titles(id)).toEqual(['b.stl', 'Objekt']);

	deleteCollection(db, id);
	expect(items()).toEqual([]);
	expect(found('')).toEqual(['Objekt', 'a.stl', 'b.stl']);
});

it('filters the gallery, but only by own collections', () => {
	const id = create('Liste');
	const object = createObject(db, 'Objekt', [idOf('teile/c.stl'), idOf('teile/d.3mf')]) as number;
	addItems(db, id, 'model', [idOf('b.stl')]);
	expect(found(`collection=${id}`)).toEqual(['b.stl']);
	addItems(db, id, 'object', [object]);
	expect(found(`collection=${id}`)).toEqual(['Objekt', 'b.stl']);
	expect(found(`collection=${id}&q=objekt`)).toEqual(['Objekt']);
	expect(found(`collection=${id}&format=stl&in=teile`)).toEqual(['Objekt']);
	removeItems(db, id, 'object', [object]);
	// One file stands for its object
	addItems(db, id, 'model', [idOf('teile/c.stl')]);
	expect(found(`collection=${id}`)).toEqual(['Objekt', 'b.stl']);
	expect(titles(id)).toEqual(['b.stl', 'c.stl']);

	expect(found(`collection=${id}`, 2)).toEqual([]);
	expect(findCollection(db, 2, id)).toBeUndefined();
	expect(listCollections(db, 2, 'de')).toEqual([]);
});

it('changes only the collections of the user', () => {
	const model = idOf('a.stl');
	const own = create('Eins');
	const second = create('Zwei');
	const foreign = create('Fremd', 2);
	const foreignToo = create('Fremd 2', 2);
	addItems(db, foreign, 'model', [model]);
	addItems(db, own, 'model', [model]);

	const change = (chosen: number[], newName = '') =>
		setCollections(db, 1, 'model', model, { chosen, newName });
	expect(change([second, foreignToo], ' Neu ')).toBeUndefined();
	const chosen = (userId: number) =>
		collectionsOf(db, userId, 'model', model, 'de')
			.filter((collection) => collection.chosen)
			.map(({ name }) => name);
	expect(chosen(1)).toEqual(['Neu', 'Zwei']);
	expect(chosen(2)).toEqual(['Fremd']);

	// Nothing changes when the name is not possible
	expect(change([], 'zwei')).toBe('nameTaken');
	expect(chosen(1)).toEqual(['Neu', 'Zwei']);

	db.delete(users).where(eq(users.id, 2)).run();
	expect(db.select().from(collections).all()).toHaveLength(3);
});

it('puts the files in the place of a dissolved object', () => {
	const id = create('Liste');
	const object = createObject(db, 'Objekt', [idOf('a.stl'), idOf('b.stl')]) as number;
	addItems(db, id, 'object', [object]);
	addItems(db, id, 'model', [idOf('a.stl')]);
	dissolveObject(db, object);
	expect(titles(id)).toEqual(['a.stl', 'b.stl']);
	expect(items()).toHaveLength(2);
});

it('keeps the place of files in the trash and of missing files', async () => {
	const library: Library = {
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
	const id = create('Liste');
	const model = idOf('a.stl');
	const object = createObject(db, 'Objekt', [idOf('b.stl')]) as number;
	addItems(db, id, 'model', [model]);
	addItems(db, id, 'object', [object]);
	const entries = findEntries(library, { models: [model, idOf('b.stl')], folders: [] });
	await changeEach(library, entries, (entry) => trashEntry(library, entry, 1));
	expect(entriesOf(db, { id, userId: 1 }, 'de', 1)).toMatchObject({
		total: 0,
		gone: 2,
		entries: []
	});
	expect(listCollections(db, 1, 'de')).toMatchObject([{ count: 0 }]);
	const trashed = listTrash(db);
	await changeEach(library, trashed, (entry) => restore(library, entry.id));
	expect(titles(id)).toEqual(['a.stl', 'Objekt']);

	rmSync(join(root, 'a.stl'));
	await scan();
	// Would be lost with the entry
	expect(listMissing(db, 1).entries).toMatchObject([{ id: model, described: true }]);
	forgetMissing(db, [model]);
	expect(entriesOf(db, { id, userId: 1 }, 'de', 1)).toMatchObject({ total: 1, gone: 0 });
});

it('shows long collections in pages', () => {
	const id = create('Liste');
	const template = db.select().from(models).where(eq(models.path, 'a.stl')).get()!;
	const ids = Array.from({ length: 70 }, (_, index) => {
		const values = { ...template, id: 1000 + index, path: `m${index}.stl` };
		return db.insert(models).values(values).returning().get().id;
	});
	addItems(db, id, 'model', ids);
	const last = entriesOf(db, { id, userId: 1 }, 'de', 9);
	expect(last).toMatchObject({ total: 70, page: 2, pages: 2 });
	// Numbers count as such
	expect(last.entries.map(({ title }) => title)).toEqual(
		Array.from({ length: 10 }, (_, index) => `m${60 + index}.stl`)
	);
});
