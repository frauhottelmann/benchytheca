import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	renameSync,
	rmSync,
	symlinkSync,
	utimesSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, type Db } from '../db/index.ts';
import { folders, models } from '../db/schema.ts';
import { AddError, checkUpload, createFolder, storeUpload, type Library } from './add.ts';
import { scanLibrary } from './scan.ts';
import { temporaryName } from './walk.ts';

let dir: string;
let root: string;
let db: Db;
let library: Library;
let added: Set<string>;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'benchytheca-'));
	root = join(dir, 'models');
	mkdirSync(join(root, 'box'), { recursive: true });
	db = openDb(join(dir, 'data'));
	added = new Set();
	library = {
		db,
		modelsDir: root,
		maxUploadSize: 1000,
		scanner: {
			noteAdded: (path) => added.add(path),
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

const bytes = (content: string) => new TextEncoder().encode(content);
const upload = (path: string, content = path, options = {}) =>
	storeUpload(library, path, new Blob([content]).stream(), {
		size: bytes(content).length,
		...options
	});
const scan = () => scanLibrary({ db, root, settleMs: 0, addedMeanwhile: added });
const allModels = () => db.select().from(models).all();
const read = (path: string) => readFileSync(join(root, path), 'utf8');

/** Resolves to what the user is told */
async function refusal(promise: Promise<unknown>) {
	const error = await promise.then(
		() => undefined,
		(error) => error
	);
	expect(error).toBeInstanceOf(AddError);
	return { code: error.code, ...error.details };
}

describe('upload', () => {
	it('stores the file and shows it without a scan', async () => {
		expect(await upload('box/part.STL', 'content')).toBe('box/part.STL');
		expect(read('box/part.STL')).toBe('content');
		expect(readdirSync(join(root, 'box'))).toEqual(['part.STL']);
		const [model] = allModels();
		expect(model).toMatchObject({ path: 'box/part.STL', format: 'stl', size: 7 });

		// The next scan has nothing left to do
		added.clear();
		expect(await scan()).toMatchObject({ added: 0, changed: 0, moved: 0, missing: 0 });
		expect(allModels()).toEqual([model]);
	});

	it('never overwrites and suggests a free name', async () => {
		writeFileSync(join(root, 'box/part.stl'), 'old');
		writeFileSync(join(root, 'box/Part (2).stl'), 'other');
		expect(await refusal(upload('box/part.stl', 'new'))).toEqual({
			code: 'exists',
			suggestion: 'part (3).stl'
		});
		expect(await refusal(upload('box/Part (2).stl', 'new'))).toEqual({
			code: 'exists',
			suggestion: 'Part (3).stl'
		});
		expect(read('box/part.stl')).toBe('old');
		expect(readdirSync(join(root, 'box'))).toHaveLength(2);
	});

	it('notices a name that is taken during the upload', async () => {
		const body = new ReadableStream<Uint8Array>({
			pull(controller) {
				writeFileSync(join(root, 'part.stl'), 'theirs');
				controller.enqueue(bytes('mine'));
				controller.close();
			}
		});
		const result = await refusal(storeUpload(library, 'part.stl', body, { size: 4 }));
		expect(result).toEqual({ code: 'exists', suggestion: 'part (2).stl' });
		expect(read('part.stl')).toBe('theirs');
		expect(readdirSync(root).sort()).toEqual(['box', 'part.stl']);
	});

	it('lets only one of two uploads have the name', async () => {
		const results = await Promise.allSettled([upload('a.stl', 'one'), upload('a.stl', 'two')]);
		expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
		expect(read('a.stl')).toBe(results[0].status === 'fulfilled' ? 'one' : 'two');
		expect(allModels()).toHaveLength(1);
		expect(readdirSync(root).sort()).toEqual(['a.stl', 'box']);
	});

	it('treats separately encoded accents as the same name', async () => {
		writeFileSync(join(root, 'Größe.stl'.normalize('NFD')), 'old');
		expect(await refusal(upload('Größe.stl'.normalize('NFC')))).toMatchObject({ code: 'exists' });
		expect(await upload('Tür.stl'.normalize('NFD'))).toBe('Tür.stl'.normalize('NFC'));
	});

	it('points to a file with the same content unless a copy is wanted', async () => {
		await upload('box/part.stl', 'same');
		expect(await refusal(upload('copy.stl', 'same'))).toEqual({
			code: 'duplicate',
			copies: ['box/part.stl']
		});
		expect(readdirSync(root)).toEqual(['box']);
		await upload('copy.stl', 'same', { keepCopy: true });
		expect(read('copy.stl')).toBe('same');
	});

	it('does not point to a copy that is gone from the disk', async () => {
		await upload('box/part.stl', 'same');
		rmSync(join(root, 'box/part.stl'));
		expect(await upload('again.stl', 'same')).toBe('again.stl');
	});

	it('gives a missing model its metadata back', async () => {
		await upload('box/part.stl', 'same');
		await upload('other.stl');
		const [{ id }] = allModels();
		rmSync(join(root, 'box/part.stl'));
		added.clear();
		await scan();
		await upload('again.stl', 'same');
		expect(allModels().find((model) => model.id === id)).toMatchObject({
			path: 'again.stl',
			missingSince: null
		});
	});

	it('leaves nothing behind when the upload is cut off', async () => {
		let sent = false;
		const body = new ReadableStream<Uint8Array>({
			pull(controller) {
				if (sent) return controller.error(new Error('Connection lost'));
				sent = true;
				controller.enqueue(bytes('half'));
			}
		});
		const result = await refusal(storeUpload(library, 'box/part.stl', body, { size: 8 }));
		expect(result).toEqual({ code: 'incomplete' });
		expect(readdirSync(join(root, 'box'))).toEqual([]);
		expect(allModels()).toEqual([]);
	});

	it('refuses a file that is shorter or longer than announced', async () => {
		expect(await refusal(upload('a.stl', 'four', { size: 5 }))).toEqual({ code: 'incomplete' });
		expect(await refusal(upload('a.stl', 'four', { size: 3 }))).toEqual({ code: 'incomplete' });
		expect(readdirSync(root)).toEqual(['box']);
	});

	it('gives up when no more data arrives', async () => {
		const cancel = vi.fn();
		const body = new ReadableStream<Uint8Array>({ cancel });
		const result = await refusal(storeUpload(library, 'a.stl', body, { size: 5, idleMs: 20 }));
		expect(result).toEqual({ code: 'incomplete' });
		expect(cancel).toHaveBeenCalled();
		expect(readdirSync(root)).toEqual(['box']);
	});

	it('checks format and size', async () => {
		expect(await refusal(checkUpload(library, 'a.txt', 5))).toEqual({ code: 'format' });
		expect(await refusal(checkUpload(library, 'stl', 5))).toEqual({ code: 'format' });
		expect(await refusal(checkUpload(library, 'a.stl', 0))).toEqual({ code: 'empty' });
		expect(await refusal(checkUpload(library, 'a.stl', 1001))).toEqual({ code: 'tooLarge' });
		expect(await checkUpload(library, 'a.stl', 1000)).toBe('a.stl');
	});
});

describe('paths outside the model folder', () => {
	it.each(['..', '../outside', 'box/..', 'box/../..', '/etc', '.', 'box//', '.hidden', 'a\0b'])(
		'refuses the folder %j',
		async (folder) => {
			mkdirSync(join(dir, 'outside'));
			mkdirSync(join(root, '.hidden'));
			expect(await refusal(upload(`${folder}/part.stl`))).toEqual({ code: 'folderGone' });
			expect(await refusal(createFolder(library, folder, 'new'))).toEqual({ code: 'folderGone' });
			expect(readdirSync(dir).sort()).toEqual(['data', 'models', 'outside']);
			expect(readdirSync(join(dir, 'outside'))).toEqual([]);
		}
	);

	it('does not follow symbolic links', async () => {
		mkdirSync(join(dir, 'outside/deep'), { recursive: true });
		symlinkSync(join(dir, 'outside'), join(root, 'link'));
		for (const folder of ['link', 'link/deep']) {
			expect(await refusal(upload(`${folder}/part.stl`))).toEqual({ code: 'folderGone' });
			expect(await refusal(createFolder(library, folder, 'new'))).toEqual({ code: 'folderGone' });
		}
		expect(readdirSync(join(dir, 'outside'), { recursive: true })).toEqual(['deep']);
	});

	it('does not write through a link that has the name of the file', async () => {
		symlinkSync(join(dir, 'secret.stl'), join(root, 'part.stl'));
		expect(await refusal(upload('part.stl'))).toMatchObject({ code: 'exists' });
		expect(existsSync(join(dir, 'secret.stl'))).toBe(false);
	});

	it.each([
		'',
		' ',
		'.',
		'..',
		'.hidden',
		'a/b',
		'a\\b',
		'a\nb',
		'a\0b',
		'@eaDir',
		'x'.repeat(300)
	])('refuses the name %j', async (name) => {
		expect(await refusal(createFolder(library, 'box', name))).toEqual({ code: 'invalidName' });
		expect(readdirSync(join(root, 'box'))).toEqual([]);
	});
});

describe('new folder', () => {
	it('is created and shown without a scan', async () => {
		expect(await createFolder(library, 'box', ' Größe 100% #1? ')).toBe('box/Größe 100% #1?');
		expect(readdirSync(join(root, 'box'))).toEqual(['Größe 100% #1?']);
		const paths = db.select().from(folders).all();
		expect(paths.map(({ path }) => path)).toEqual(['', 'box', 'box/Größe 100% #1?']);
	});

	it('suggests a free name', async () => {
		writeFileSync(join(root, 'v1.2'), '');
		expect(await refusal(createFolder(library, '', 'box'))).toEqual({
			code: 'exists',
			suggestion: 'box (2)'
		});
		expect(await refusal(createFolder(library, '', 'v1.2'))).toEqual({
			code: 'exists',
			suggestion: 'v1.2 (2)'
		});
	});
});

describe('together with scans', () => {
	it('keeps what is added after a running scan has passed the folder', async () => {
		await upload('first.stl');
		await scan();
		// Everything was written after this scan had listed the files
		const disk = join(dir, 'disk');
		await createFolder(library, '', 'new');
		await upload('new/part.stl');
		renameSync(join(root, 'new'), disk);
		expect(await scan()).toMatchObject({ missing: 0 });
		expect(allModels().map(({ missingSince }) => missingSince)).toEqual([null, null]);

		added.clear();
		expect(await scan()).toMatchObject({ missing: 1 });
	});

	it('adds nothing to a drive that is not mounted', async () => {
		await upload('part.stl');
		rmSync(join(root, 'part.stl'));
		rmSync(join(root, 'box'), { recursive: true });
		expect(await refusal(upload('new.stl'))).toEqual({ code: 'unavailable' });
		expect(await refusal(createFolder(library, '', 'new'))).toEqual({ code: 'unavailable' });
	});

	it('removes only old files of uploads that were cut off', async () => {
		const old = temporaryName();
		const current = temporaryName();
		for (const name of [old, current, '.benchytheca-upload-mine']) {
			writeFileSync(join(root, 'box', name), '');
		}
		const longAgo = new Date(Date.now() - 25 * 60 * 60_000);
		utimesSync(join(root, 'box', old), longAgo, longAgo);
		utimesSync(join(root, 'box/.benchytheca-upload-mine'), longAgo, longAgo);
		await scan();
		expect(readdirSync(join(root, 'box')).sort()).toEqual(
			[current, '.benchytheca-upload-mine'].sort()
		);
	});
});

// Root may write everywhere
it.skipIf(process.getuid?.() === 0)('reports missing write permission', async () => {
	chmodSync(join(root, 'box'), 0o555);
	expect(await refusal(upload('box/part.stl'))).toEqual({ code: 'notWritable' });
	expect(await refusal(createFolder(library, 'box', 'new'))).toEqual({ code: 'notWritable' });
	chmodSync(join(root, 'box'), 0o755);
});
