import {
	appendFileSync,
	chmodSync,
	mkdirSync,
	mkdtempSync,
	renameSync,
	rmSync,
	symlinkSync,
	utimesSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { asc } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, type Db } from '../db/index.ts';
import { folders, models } from '../db/schema.ts';
import { scanLibrary } from './scan.ts';

let dir: string;
let root: string;
let db: Db;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'benchytheca-'));
	root = join(dir, 'models');
	mkdirSync(root);
	db = openDb(join(dir, 'data'));
});

afterEach(() => {
	vi.restoreAllMocks();
	db.$client.close();
	rmSync(dir, { recursive: true });
});

function write(path: string, content = path) {
	mkdirSync(dirname(join(root, path)), { recursive: true });
	writeFileSync(join(root, path), content);
}

const scan = () => scanLibrary({ db, root, settleMs: 0 });
const all = () => db.select().from(models).orderBy(asc(models.path)).all();
const byPath = (path: string) => all().find((model) => model.path === path)!;
const folderPaths = () =>
	db
		.select()
		.from(folders)
		.orderBy(asc(folders.path))
		.all()
		.map(({ path }) => path);

describe('first scan', () => {
	it('adds model files at any depth and ignores everything else', async () => {
		write('top.STL');
		write('a/b/deep.3mf');
		write('a/part.step');
		write('a/other.Stp');
		write('a/readme.txt');
		write('stl');
		write('a/._part.stl');
		write('.hidden/x.stl');
		write('@eaDir/top.STL/x.stl');
		mkdirSync(join(root, 'empty'));

		expect(await scan()).toMatchObject({ added: 4, unreadable: 0, unsettled: 0 });
		expect(all().map(({ path, format }) => [path, format])).toEqual([
			['a/b/deep.3mf', '3mf'],
			['a/other.Stp', 'step'],
			['a/part.step', 'step'],
			['top.STL', 'stl']
		]);
		expect(folderPaths()).toEqual(['', 'a', 'a/b', 'empty']);
	});

	it('does not follow symbolic links', async () => {
		writeFileSync(join(dir, 'secret.stl'), 'x');
		symlinkSync(join(dir, 'secret.stl'), join(root, 'link.stl'));
		symlinkSync(dir, join(root, 'outside'));
		expect(await scan()).toMatchObject({ added: 0 });
		expect(folderPaths()).toEqual(['']);
	});

	it('accepts an empty folder', async () => {
		expect(await scan()).toMatchObject({ added: 0 });
	});
});

describe('detecting changes', () => {
	it('leaves unchanged files alone and does not read them again', async () => {
		write('a.stl');
		await scan();
		const before = all();
		const onProgress = vi.fn();
		await scanLibrary({ db, root, settleMs: 0, onProgress });
		expect(onProgress.mock.calls).toEqual([[0, 0]]);
		expect(all()).toEqual(before);
	});

	it('adds a new path with an unknown checksum', async () => {
		write('a.stl');
		await scan();
		write('b.stl');
		expect(await scan()).toMatchObject({ added: 1, moved: 0 });
		expect(all()).toHaveLength(2);
	});

	it('treats a new path with the same checksum as moved when the old path is gone', async () => {
		write('a.stl');
		await scan();
		const { id } = byPath('a.stl');
		mkdirSync(join(root, 'sub'));
		renameSync(join(root, 'a.stl'), join(root, 'sub/b.stl'));
		expect(await scan()).toMatchObject({ added: 0, moved: 1, missing: 0 });
		expect(all()).toHaveLength(1);
		expect(byPath('sub/b.stl')).toMatchObject({ id, missingSince: null });
	});

	it('recognizes a file that comes back elsewhere after a later scan', async () => {
		write('a.stl');
		write('keep.stl');
		await scan();
		const { id } = byPath('a.stl');
		rmSync(join(root, 'a.stl'));
		await scan();
		write('b.stl', 'a.stl');
		expect(await scan()).toMatchObject({ moved: 1 });
		expect(byPath('b.stl').id).toBe(id);
	});

	it('keeps copies apart by name when their folder is renamed', async () => {
		write('old/a.stl', 'same');
		write('old/b.stl', 'same');
		await scan();
		const ids = [byPath('old/a.stl').id, byPath('old/b.stl').id];
		renameSync(join(root, 'old'), join(root, 'new'));
		expect(await scan()).toMatchObject({ added: 0, moved: 2, missing: 0 });
		expect([byPath('new/a.stl').id, byPath('new/b.stl').id]).toEqual(ids);
		expect(folderPaths()).toEqual(['', 'new']);
	});

	it('adds a second model when the old path still exists', async () => {
		write('a.stl', 'same');
		await scan();
		write('b.stl', 'same');
		expect(await scan()).toMatchObject({ added: 1, moved: 0 });
		expect(byPath('a.stl').checksum).toBe(byPath('b.stl').checksum);
	});

	it('updates the model when the content at the same path changes', async () => {
		write('a.stl', 'old');
		await scan();
		const before = byPath('a.stl');
		write('a.stl', 'new content');
		expect(await scan()).toMatchObject({ added: 0, changed: 1 });
		expect(byPath('a.stl')).toMatchObject({ id: before.id, size: 11 });
		expect(byPath('a.stl').checksum).not.toBe(before.checksum);
	});

	it('marks a file as missing without deleting it, and restores it', async () => {
		write('sub/a.stl');
		write('keep.stl');
		await scan();
		const { id } = byPath('sub/a.stl');
		renameSync(join(root, 'sub'), join(dir, 'away'));
		expect(await scan()).toMatchObject({ missing: 1 });
		expect(byPath('sub/a.stl')).toMatchObject({ id, folderId: null });
		expect(byPath('sub/a.stl').missingSince).not.toBeNull();
		expect(await scan()).toMatchObject({ missing: 0 });

		renameSync(join(dir, 'away'), join(root, 'sub'));
		await scan();
		expect(byPath('sub/a.stl')).toMatchObject({ id, missingSince: null });
		expect(byPath('sub/a.stl').folderId).not.toBeNull();
	});
});

describe('protection against wrong conclusions', () => {
	it('aborts when the folder is suddenly empty', async () => {
		write('a.stl');
		await scan();
		rmSync(join(root, 'a.stl'));
		await expect(scan()).rejects.toMatchObject({ code: 'rootEmpty' });
		expect(byPath('a.stl').missingSince).toBeNull();
	});

	it('aborts when the folder is unreachable', async () => {
		write('a.stl');
		await scan();
		renameSync(root, join(dir, 'gone'));
		await expect(scan()).rejects.toMatchObject({ code: 'rootUnreachable' });
		expect(byPath('a.stl').missingSince).toBeNull();
	});

	// root ignores file permissions
	it.skipIf(process.getuid?.() === 0)('keeps what is below an unreadable folder', async () => {
		write('locked/sub/a.stl');
		await scan();
		chmodSync(join(root, 'locked'), 0);
		try {
			expect(await scan()).toMatchObject({ missing: 0, unreadable: 1 });
			expect(byPath('locked/sub/a.stl').missingSince).toBeNull();
			expect(folderPaths()).toEqual(['', 'locked', 'locked/sub']);
		} finally {
			chmodSync(join(root, 'locked'), 0o755);
		}
	});

	it('leaves files that are still being written for the next scan', async () => {
		write('a.stl', 'start');
		const writer = setTimeout(() => appendFileSync(join(root, 'a.stl'), ' more'), 50);
		expect(await scanLibrary({ db, root, settleMs: 200 })).toMatchObject({
			added: 0,
			unsettled: 1
		});
		clearTimeout(writer);
		expect(await scan()).toMatchObject({ added: 1, unsettled: 0 });
	});

	it('does not wait when nothing changed recently', async () => {
		write('a.stl');
		utimesSync(join(root, 'a.stl'), 1000, 1000);
		await scanLibrary({ db, root, settleMs: 60_000 });
		expect(all()).toHaveLength(1);
	});

	it('can be aborted and picks up where it stopped', async () => {
		write('a.stl');
		write('b.stl');
		const controller = new AbortController();
		const onProgress = (done: number) => done === 1 && controller.abort();
		await expect(
			scanLibrary({ db, root, settleMs: 0, signal: controller.signal, onProgress })
		).rejects.toThrow();
		expect(all()).toHaveLength(1);
		expect(await scan()).toMatchObject({ added: 1 });
	});
});
