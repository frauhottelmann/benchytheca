import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openDb, type Db } from '../db/index.ts';
import { models } from '../db/schema.ts';
import { viewFolder } from './browse.ts';
import { attachment, zipFiles } from './download.ts';
import { Scanner } from './scanner.ts';
import { openFile } from './walk.ts';

let dir: string;
let root: string;
let db: Db;
let scanner: Scanner;

beforeEach(() => {
	vi.spyOn(console, 'log').mockImplementation(() => {});
	vi.spyOn(console, 'error').mockImplementation(() => {});
	dir = mkdtempSync(join(tmpdir(), 'benchytheca-'));
	root = join(dir, 'models');
	db = openDb(join(dir, 'data'));
	scanner = new Scanner(db, root, join(dir, 'data'), 0);
});

afterEach(() => {
	vi.restoreAllMocks();
	scanner.stop();
	db.$client.close();
	rmSync(dir, { recursive: true });
});

const idle = () => vi.waitFor(() => expect(scanner.status().running).toBe(false), 5000);

it('records why a scan failed and recovers', async () => {
	scanner.request();
	expect(scanner.status().running).toBe(true);
	await idle();
	expect(scanner.status().last?.error).toBe('rootUnreachable');

	mkdirSync(root);
	scanner.request();
	await idle();
	expect(scanner.status().last?.error).toBeNull();
});

it('scans again when requested during a scan', async () => {
	mkdirSync(root);
	writeFileSync(join(root, 'a.stl'), 'a');
	scanner.request();
	scanner.request();
	await idle();
	expect(scanner.status().last?.id).toBe(2);
	expect(db.select().from(models).all()).toHaveLength(1);
});

it('counts as running while a requested scan waits for a change', async () => {
	mkdirSync(root);
	await scanner.paused(async () => {
		expect(scanner.status().running).toBe(false);
		scanner.request();
		expect(scanner.status().running).toBe(true);
	});
	expect(scanner.status().running).toBe(true);
	await idle();
	expect(scanner.status().last?.id).toBe(1);
});

it('shows only the branch of the tree that leads to the folder', async () => {
	for (const path of ['a10/x', 'a2/y/z', 'b']) mkdirSync(join(root, path), { recursive: true });
	scanner.request();
	await idle();
	const view = viewFolder(db, 'a2', 'de')!;
	expect(view.tree.map(({ name, children }) => [name, children.map((c) => c.name)])).toEqual([
		['a2', ['y']],
		['a10', []],
		['b', []]
	]);
	expect(viewFolder(db, 'nope', 'de')).toBeUndefined();
});

it('opens nothing outside the model folder', async () => {
	mkdirSync(root);
	writeFileSync(join(dir, 'secret.stl'), 'x');
	expect(await openFile(root, '../secret.stl')).toBeUndefined();
});

it('predicts the size of a ZIP and leaves out files that are gone', async () => {
	mkdirSync(root);
	writeFileSync(join(root, 'ä.stl'), 'content');
	const zip = await zipFiles(root, ['ä.stl', 'gone.stl'], (path) => `models/${path}`);
	const bytes = Buffer.from(await new Response(zip.body).arrayBuffer());
	expect(BigInt(bytes.length)).toBe(zip.size);
	expect(bytes.includes('models/ä.stl')).toBe(true);
	expect(bytes.includes('gone.stl')).toBe(false);
});

it('encodes file names for the download header', () => {
	expect(attachment("Bö'x (1).3mf")).toBe(
		`attachment; filename="B_'x (1).3mf"; filename*=UTF-8''B%C3%B6%27x%20%281%29.3mf`
	);
	expect(attachment('a"b\r\n%ö.stl')).toBe(
		`attachment; filename="a_b____.stl"; filename*=UTF-8''a%22b%0D%0A%25%C3%B6.stl`
	);
});
