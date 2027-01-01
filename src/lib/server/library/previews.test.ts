import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LARGE_FILE } from '#lib/formats.ts';
import { threeMf, tinyPng } from '#lib/testing/files.ts';
import { openDb, type Db } from '../db/index.ts';
import { contents, models } from '../db/schema.ts';
import {
	pendingPreviews,
	readPreview,
	removeUnusedPreviews,
	storePreview,
	storeSize,
	takeEmbeddedPreviews,
	type Previews
} from './previews.ts';
import { scanLibrary } from './scan.ts';

let dir: string;
let root: string;
let db: Db;
let library: Previews;

beforeEach(() => {
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	dir = mkdtempSync(join(tmpdir(), 'benchytheca-'));
	root = join(dir, 'models');
	mkdirSync(root);
	db = openDb(join(dir, 'data'));
	library = { db, modelsDir: root, dataDir: join(dir, 'data') };
});

afterEach(() => {
	vi.restoreAllMocks();
	db.$client.close();
	rmSync(dir, { recursive: true });
});

const write = (path: string, content: string | Uint8Array) =>
	writeFileSync(join(root, path), content);
const scan = () => scanLibrary({ db, root, settleMs: 0 });
const checksumOf = (path: string) =>
	db
		.select()
		.from(models)
		.all()
		.find((model) => model.path === path)!.checksum;
const images = () =>
	readdirSync(join(dir, 'data/previews'), { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile())
		.map(({ name }) => name);

it('takes over the image embedded in a 3MF file', async () => {
	write('named.3mf', threeMf({ 'Metadata/plate.png': tinyPng }, 'Metadata/plate.png'));
	write('usual.3mf', threeMf({ 'Metadata/thumbnail.png': tinyPng, x: 'x' }));
	write('none.3mf', threeMf({ a: 'b' }));
	write('text.3mf', threeMf({ 'Metadata/thumbnail.png': '<svg onload="alert(1)"/>' }));
	write('broken.3mf', 'not a zip');
	write('part.stl', 'x');
	await scan();
	await takeEmbeddedPreviews(library);

	for (const path of ['named.3mf', 'usual.3mf']) {
		const preview = await readPreview(library, checksumOf(path));
		expect(preview?.type).toBe('image/png');
		expect(preview?.image.equals(tinyPng)).toBe(true);
	}
	expect(pendingPreviews(db).map(({ checksum }) => checksum)).toEqual(
		['broken.3mf', 'none.3mf', 'part.stl', 'text.3mf'].map(checksumOf)
	);
	// Every file is only looked at once
	expect(db.select().from(contents).all()).toHaveLength(5);
});

it('keeps the first image and combines it with the dimensions', async () => {
	storeSize(db, 'abc', { width: 1, depth: 2, height: 3 });
	expect(await storePreview(library, 'abc', tinyPng)).toBe(true);
	expect(await storePreview(library, 'abc', Buffer.concat([tinyPng, tinyPng]))).toBe(true);
	expect(await storePreview(library, 'def', Buffer.from('<html>'))).toBe(false);
	expect((await readPreview(library, 'abc'))?.image.equals(tinyPng)).toBe(true);
	expect(db.select().from(contents).all()).toEqual([
		{ checksum: 'abc', width: 1, depth: 2, height: 3, preview: 'png' }
	]);
	expect(images()).toEqual(['abc']);
});

it('starts anew when the content of a file changes and tidies up', async () => {
	write('a.stl', 'one');
	write('copy.stl', 'one');
	await scan();
	const first = checksumOf('a.stl');
	expect(pendingPreviews(db)).toHaveLength(1);
	await storePreview(library, first, tinyPng);
	expect(pendingPreviews(db)).toHaveLength(0);

	write('a.stl', 'other');
	await scan();
	expect(pendingPreviews(db).map(({ checksum }) => checksum)).toEqual([checksumOf('a.stl')]);
	await removeUnusedPreviews(library);
	expect(images()).toEqual([first]);

	write('copy.stl', 'third');
	await scan();
	await removeUnusedPreviews(library);
	expect(images()).toEqual([]);
	expect(db.select().from(contents).all()).toEqual([]);
});

it('offers a preview again when its image is lost', async () => {
	write('a.stl', 'one');
	await scan();
	const checksum = checksumOf('a.stl');
	await storePreview(library, checksum, tinyPng);
	rmSync(join(dir, 'data/previews'), { recursive: true });
	expect(await readPreview(library, checksum)).toBeUndefined();
	expect(pendingPreviews(db)).toHaveLength(1);
});

it('leaves out missing and very large files', async () => {
	write('a.stl', 'one');
	write('b.stl', 'two');
	write('c.stl', 'three');
	await scan();
	rmSync(join(root, 'a.stl'));
	await scan();
	db.update(models)
		.set({ size: LARGE_FILE + 1 })
		.run();
	expect(pendingPreviews(db)).toHaveLength(0);
	db.update(models).set({ size: LARGE_FILE }).run();
	expect(pendingPreviews(db)).toHaveLength(2);
});
