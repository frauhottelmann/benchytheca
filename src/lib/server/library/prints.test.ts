import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { parseSearch, searchHref } from '#lib/search.ts';
import { openDb, type Db } from '../db/index.ts';
import { models, prints, users } from '../db/schema.ts';
import { forgetMissing, listMissing } from './cleanup.ts';
import { createObject } from './objects.ts';
import { printOf, removePrint, savePrint } from './prints.ts';
import { scanLibrary } from './scan.ts';
import { search } from './search.ts';

let dir: string;
let root: string;
let db: Db;
const scan = () => scanLibrary({ db, root, settleMs: 0 });

beforeEach(async () => {
	dir = mkdtempSync(join(tmpdir(), 'benchytheca-'));
	root = join(dir, 'models');
	mkdirSync(root);
	db = openDb(join(dir, 'data'));
	for (const name of ['a.stl', 'b.stl', 'c.3mf']) writeFileSync(join(root, name), name);
	await scan();
	db.insert(users).values({ id: 2, name: 'B', key: 'b', role: 'viewer', passwordHash: 'x' }).run();
});

afterEach(() => {
	db.$client.close();
	rmSync(dir, { recursive: true });
});

const idOf = (path: string) => db.select().from(models).where(eq(models.path, path)).get()!.id;
const found = (address: string, userId = 1) =>
	search(db, parseSearch(new URLSearchParams(address)), 'de', userId).entries.map(
		({ title, printed }) => `${title} ${printed}`
	);

it('remembers the last print of each user', () => {
	const id = idOf('a.stl');
	expect(printOf(db, 1, id)).toBeUndefined();
	expect(savePrint(db, 1, id, '2026-02-28')).toBe(true);
	expect(printOf(db, 1, id)).toEqual({ date: '2026-02-28' });
	expect(printOf(db, 2, id)).toBeUndefined();
	savePrint(db, 1, id, '');
	expect(printOf(db, 1, id)).toEqual({ date: null });
	for (const text of ['2026-02-30', '2026-2-3', 'gestern', '2026-02-28T10:00', '2026-13-01']) {
		expect(savePrint(db, 1, id, text), text).toBe(false);
	}
	expect(printOf(db, 1, id)).toEqual({ date: null });
	savePrint(db, 2, id, '');
	removePrint(db, 1, id);
	expect(printOf(db, 1, id)).toBeUndefined();
	expect(printOf(db, 2, id)).toBeDefined();
	db.delete(users).where(eq(users.id, 2)).run();
	expect(db.select().from(prints).all()).toEqual([]);
});

it('marks and filters models and objects', () => {
	savePrint(db, 1, idOf('a.stl'), '');
	expect(found('sort=name')).toEqual(['a.stl 1', 'b.stl 0', 'c.3mf 0']);
	expect(found('printed=yes')).toEqual(['a.stl 1']);
	expect(found('printed=no&sort=name')).toEqual(['b.stl 0', 'c.3mf 0']);
	expect(found('printed=yes', 2)).toEqual([]);
	expect(found('printed=no', 2)).toHaveLength(3);

	// In both, as long as some files are not printed
	createObject(db, 'Objekt', [idOf('a.stl'), idOf('b.stl')]);
	expect(found('printed=yes')).toEqual(['Objekt 1']);
	expect(found('printed=no&sort=name')).toEqual(['c.3mf 0', 'Objekt 1']);
	savePrint(db, 1, idOf('b.stl'), '');
	expect(found('printed=no')).toEqual(['c.3mf 0']);
	expect(found('printed=yes')).toEqual(['Objekt 2']);
	expect(found('sort=name', 2)).toEqual(['c.3mf 0', 'Objekt 0']);
});

it('is part of the address', () => {
	expect(searchHref(parseSearch(new URLSearchParams('printed=no')))).toBe('/search?printed=no');
	expect(parseSearch(new URLSearchParams('printed=x')).printed).toBeNull();
});

it('goes with the entry of a missing file', async () => {
	const id = idOf('a.stl');
	savePrint(db, 2, id, '');
	rmSync(join(root, 'a.stl'));
	await scan();
	expect(printOf(db, 2, id)).toBeDefined();
	expect(listMissing(db, 1).entries).toMatchObject([{ id, described: true }]);
	forgetMissing(db, [id]);
	expect(db.select().from(prints).all()).toEqual([]);
});
