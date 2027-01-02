import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { openDb, type Db } from '../db/index.ts';
import { models, tags } from '../db/schema.ts';
import { countIssues, forgetMissing, listDuplicates, listMissing } from './cleanup.ts';
import { saveMetadata } from './metadata.ts';
import { saveNotes } from './notes.ts';
import { scanLibrary } from './scan.ts';

let dir: string;
let root: string;
let db: Db;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'benchytheca-'));
	root = join(dir, 'models');
	db = openDb(join(dir, 'data'));
});

afterEach(() => {
	db.$client.close();
	rmSync(dir, { recursive: true });
});

const scan = () => scanLibrary({ db, root, settleMs: 0 });

async function add(files: Record<string, string>) {
	for (const [path, content] of Object.entries(files)) {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), content);
	}
	await scan();
}

const idOf = (path: string) =>
	db
		.select()
		.from(models)
		.all()
		.find((model) => model.path === path)!.id;
const describe = (path: string, title: string, tags = '') =>
	saveMetadata(db, idOf(path), { title, source: '', license: '', tags });

it('finds nothing in a tidy library', async () => {
	await add({ 'a.stl': 'a', 'b.stl': 'b' });
	expect(countIssues(db)).toEqual({ missing: 0, duplicates: 0, trash: 0 });
	expect(listMissing(db, 1)).toEqual({ total: 0, page: 1, pages: 1, entries: [] });
	expect(listDuplicates(db, 1)).toEqual({ total: 0, page: 1, pages: 1, extra: 0, entries: [] });
});

it('lists duplicates by the space they waste', async () => {
	await add({
		'a.stl': 'klein',
		'x/b.stl': 'klein',
		'x/c.stl': 'klein',
		'd.stl': 'deutlich länger',
		'e.stl': 'deutlich länger',
		'f.stl': 'einmalig'
	});
	describe('x/b.stl', 'Titel');
	const { total, extra, entries } = listDuplicates(db, 1);
	expect(total).toBe(2);
	expect(extra).toBe(2 * 5 + 16);
	expect(entries.map(({ places }) => places.map(({ path }) => path))).toEqual([
		['d.stl', 'e.stl'],
		['a.stl', 'x/b.stl', 'x/c.stl']
	]);
	expect(entries[1].places.map(({ described }) => described)).toEqual([false, true, false]);

	// Missing files take up no space
	rmSync(join(root, 'd.stl'));
	await scan();
	expect(countIssues(db)).toEqual({ missing: 1, duplicates: 1, trash: 0 });
});

it('lists missing files, where they went and what would be lost', async () => {
	await add({ 'a.stl': 'a', 'b.stl': 'b', 'kopie von a.stl': 'a' });
	saveNotes(db, 1, idOf('b.stl'), 'Notiz');
	rmSync(join(root, 'a.stl'));
	await scan();
	db.run(sql`UPDATE models SET missing_since = missing_since - 1000`);
	rmSync(join(root, 'b.stl'));
	await scan();
	expect(listMissing(db, 1).entries).toMatchObject([
		{ path: 'b.stl', described: true, copies: [] },
		{ path: 'a.stl', described: false, copies: ['kopie von a.stl'] }
	]);
});

it('forgets only entries whose file is missing', async () => {
	await add({ 'a.stl': 'a', 'b.stl': 'b', 'c.stl': 'c' });
	describe('a.stl', 'A', 'weg');
	describe('b.stl', 'B', 'bleibt');
	saveNotes(db, 1, idOf('a.stl'), 'weg');
	saveNotes(db, 1, idOf('b.stl'), 'bleibt');
	const ids = ['a.stl', 'b.stl', 'c.stl'].map(idOf);
	rmSync(join(root, 'a.stl'));
	rmSync(join(root, 'c.stl'));
	await scan();
	forgetMissing(db, [ids[0], ids[1], 999, NaN]);
	expect(
		db
			.select()
			.from(models)
			.all()
			.map(({ path }) => path)
	).toEqual(['b.stl', 'c.stl']);
	expect(
		db
			.select()
			.from(tags)
			.all()
			.map(({ name }) => name)
	).toEqual(['bleibt']);
	expect(db.get(sql`SELECT count(*) AS n FROM models_search`)).toEqual({ n: 2 });
	expect(db.all(sql`SELECT text FROM notes_search`)).toEqual([{ text: 'bleibt' }]);

	// Coming back, it is a new file. The one that was kept is still known.
	writeFileSync(join(root, 'neu.stl'), 'c');
	await add({ 'a.stl': 'a' });
	expect(idOf('neu.stl')).toBe(ids[2]);
	expect(db.select().from(models).all()).toHaveLength(3);
	expect(listMissing(db, 1).total).toBe(0);
});

it('splits long lists into pages', async () => {
	await add(Object.fromEntries(Array.from({ length: 130 }, (_, n) => [`${n}.stl`, `${n >> 1}`])));
	expect(listDuplicates(db, 2)).toMatchObject({ total: 65, page: 2, pages: 2 });
	expect(listDuplicates(db, 2).entries).toHaveLength(5);
	renameSync(root, join(dir, 'weg'));
	await add({ 'x.stl': 'x' });
	expect(listMissing(db, 1).entries).toHaveLength(60);
	expect(listMissing(db, 9)).toMatchObject({ total: 130, page: 3, pages: 3 });
});
