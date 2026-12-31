import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseSearch, searchHref } from '#lib/search.ts';
import { openDb, type Db } from '../db/index.ts';
import { models, tags } from '../db/schema.ts';
import { allTags, parseSource, parseTags, saveMetadata, tagsOf } from './metadata.ts';
import { scanLibrary } from './scan.ts';
import { completeIndex } from './search-index.ts';
import { PAGE_SIZE, search } from './search.ts';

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

async function add(...paths: string[]) {
	for (const path of paths) {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), path);
	}
	await scanLibrary({ db, root, settleMs: 0 });
}

const idOf = (path: string) =>
	db
		.select()
		.from(models)
		.all()
		.find((model) => model.path === path)!.id;
const save = (path: string, values: Partial<Parameters<typeof saveMetadata>[2]>) =>
	saveMetadata(db, idOf(path), {
		title: '',
		notes: '',
		source: '',
		license: '',
		tags: '',
		...values
	});
const run = (address: string) => search(db, parseSearch(new URLSearchParams(address)), 'de');
const titles = (address: string) => run(address).models.map(({ title }) => title);

describe('search', () => {
	it('finds parts of words, in any order and in every field', async () => {
		await add('Büro/Kabelhalter_groß.stl', 'Büro/vase.stl', 'Küche/Haken.3mf');
		save('Büro/vase.stl', {
			title: 'Schöne Blumenvase',
			notes: 'Mit 0,2 mm drucken',
			source: 'printables.com/model/123',
			tags: 'Deko, Geschenk'
		});
		for (const text of [
			'halter',
			'KABEL gro',
			'gross kabel',
			'büro halter',
			'buro kabel',
			'er_g'
		]) {
			expect(titles(`q=${text}`), text).toEqual(['Kabelhalter_groß.stl']);
		}
		for (const text of ['blumen', 'VASE.stl', 'schone', 'drucken', 'printables', 'gesch deko']) {
			expect(titles(`q=${text}`), text).toEqual(['Schöne Blumenvase']);
		}
		expect(titles('q=blumen halter')).toEqual([]);
	});

	it('finds short words and takes everything literally', async () => {
		await add('M3 100%.stl', 'M4 100x.stl', 'a"b OR c.stl', 'x_y.stl', 'xzy.stl');
		expect(titles('q=m3')).toEqual(['M3 100%.stl']);
		expect(titles('q=0%25')).toEqual(['M3 100%.stl']);
		expect(titles('q=x_')).toEqual(['x_y.stl']);
		expect(titles('q=a"b')).toEqual(['a"b OR c.stl']);
		for (const text of ['"', '""""', 'NEAR(', 'a*', '-stl', 'title:x', "'", '\\', '🎄']) {
			expect(() => run(`q=${encodeURIComponent(text)}`), text).not.toThrow();
		}
		expect(titles(`q=${encodeURIComponent('M3 AND stl')}`)).toEqual([]);
	});

	it('finds names that are stored with separate accents', async () => {
		await add('Tür/Größe.stl'.normalize('NFD'));
		expect(titles(`q=${'größe'.normalize('NFC')}`)).toHaveLength(1);
		expect(run(`q=${'tür'.normalize('NFC')}`).folders).toHaveLength(1);
	});

	it('puts matches in the title before those in notes', async () => {
		await add('a.stl', 'b.stl', 'c.stl');
		save('a.stl', { title: 'Drache' });
		save('b.stl', { notes: 'Passt zum Drachen' });
		save('c.stl', { notes: 'Drache, Drache' });
		expect(titles('q=drache')[0]).toBe('Drache');
		expect(titles('q=drache')).toHaveLength(3);
	});

	it('searches in a folder and its subfolders and finds folders', async () => {
		await add('Deko/vase.stl', 'Deko/alt/vase2.stl', 'Deko 2/vase3.stl', 'Vasen/Deko/x.stl');
		expect(titles('q=vase&in=Deko&sort=name')).toEqual(['vase.stl', 'vase2.stl']);
		expect(run('q=deko').folders).toEqual(['Deko', 'Deko 2', 'Vasen/Deko']);
		expect(run('q=deko&in=Vasen').folders).toEqual(['Vasen/Deko']);
		expect(run('').folders).toEqual([]);
		expect(run('in=gibtsnicht').total).toBe(0);
	});

	it('filters by tags and format', async () => {
		await add('a.stl', 'b.stl', 'c.3mf');
		save('a.stl', { tags: 'Deko, PETG' });
		save('b.stl', { tags: 'deko' });
		save('c.3mf', { tags: 'PETG' });
		expect(titles('tag=Deko&sort=name')).toEqual(['a.stl', 'b.stl']);
		expect(titles('tag=deko&tag=petg')).toEqual(['a.stl']);
		expect(titles('tag=PETG&format=3mf')).toEqual(['c.3mf']);
		expect(titles('tag=unbekannt')).toEqual([]);
	});

	it('sorts by name, size and age', async () => {
		await add('teil10.stl');
		await add('teil2.stl');
		await add('sehr langer name.stl');
		save('teil10.stl', { title: 'Ärger' });
		db.run(sql`UPDATE models SET created_at = id * 1000`);
		expect(titles('sort=name')).toEqual(['Ärger', 'sehr langer name.stl', 'teil2.stl']);
		expect(titles('sort=size')).toEqual(['sehr langer name.stl', 'Ärger', 'teil2.stl']);
		expect(titles('')).toEqual(['sehr langer name.stl', 'teil2.stl', 'Ärger']);
	});

	it('splits results into pages', async () => {
		await add(...Array.from({ length: PAGE_SIZE + 5 }, (_, n) => `${n}.stl`));
		expect(run('sort=name')).toMatchObject({ total: PAGE_SIZE + 5, page: 1, pages: 2 });
		expect(titles('sort=name&page=2')[0]).toBe(`${PAGE_SIZE}.stl`);
		expect(run('page=99')).toMatchObject({ page: 2 });
		expect(run('page=-1')).toMatchObject({ page: 1 });
	});

	it('leaves out missing models and follows moved ones', async () => {
		await add('alt/vase.stl', 'b.stl');
		save('alt/vase.stl', { title: 'Meine Vase', tags: 'Deko' });
		renameSync(join(root, 'alt'), join(root, 'neu'));
		await add();
		expect(titles('q=neu vase')).toEqual(['Meine Vase']);
		expect(titles('q=alt')).toEqual([]);
		expect(titles('tag=Deko')).toEqual(['Meine Vase']);

		rmSync(join(root, 'neu'), { recursive: true });
		await add();
		expect(titles('q=vase')).toEqual([]);
		expect(allTags(db)).toEqual([]);
	});

	it('adds models from before there was an index', async () => {
		await add('a.stl', 'b.stl');
		db.run(sql`DELETE FROM models_search`);
		expect(titles('')).toEqual([]);
		completeIndex(db);
		completeIndex(db);
		expect(titles('sort=name')).toEqual(['a.stl', 'b.stl']);
	});
});

describe('metadata', () => {
	it('keeps the first spelling of tags and removes unused ones', async () => {
		await add('a.stl', 'b.stl');
		save('a.stl', { tags: ' Größe , PETG,, größe,Zum  Basteln' });
		save('b.stl', { tags: 'GRÖSSE, petg' });
		expect(tagsOf(db, [idOf('a.stl')]).get(idOf('a.stl'))).toEqual([
			'Größe',
			'PETG',
			'Zum Basteln'
		]);
		expect(allTags(db)[0]).toEqual({ name: 'PETG', count: 2 });
		save('a.stl', { tags: '' });
		save('b.stl', { tags: 'petg' });
		expect(
			db
				.select()
				.from(tags)
				.all()
				.map(({ name }) => name)
		).toEqual(['PETG']);
	});

	it('falls back to the file name without a title', async () => {
		await add('a.stl');
		save('a.stl', { title: ' Neu ' });
		expect(titles('')).toEqual(['Neu']);
		save('a.stl', { title: '  ' });
		expect(titles('')).toEqual(['a.stl']);
	});

	it('changes nothing when something is wrong', async () => {
		await add('a.stl');
		save('a.stl', { title: 'Gut', tags: 'x' });
		expect(save('a.stl', { source: 'javascript:alert(1)' })).toBe('invalidSource');
		expect(save('a.stl', { tags: 'y'.repeat(51) })).toBe('tagTooLong');
		expect(save('a.stl', { title: 'y'.repeat(201) })).toBe('tooLong');
		expect(titles('tag=x')).toEqual(['Gut']);
	});

	it('accepts only web addresses as the source', () => {
		expect(parseSource('')).toBe('');
		expect(parseSource('printables.com/model/1')).toBe('https://printables.com/model/1');
		expect(parseSource('http://example.com')).toBe('http://example.com/');
		for (const text of ['javascript:alert(1)', 'data:text/html,x', 'ftp://a.b', 'a b', 'wort']) {
			expect(parseSource(text), text).toBeUndefined();
		}
	});

	it('separates tags', () => {
		expect(parseTags('a, b\nc,,A , ')).toEqual(['a', 'b', 'c']);
	});
});

it('keeps queries in the address', () => {
	const address = 'q=a+b&in=x%2Fy&from=x%2Fy%2Fz&tag=1&tag=2&format=stl&sort=size&page=3';
	expect(searchHref(parseSearch(new URLSearchParams(address)))).toBe(`/search?${address}`);
	expect(searchHref({})).toBe('/search');
	expect(searchHref({ text: 'a', sort: 'newest' })).toBe('/search?q=a&sort=newest');
	expect(searchHref({ sort: 'newest' })).toBe('/search');
	expect(parseSearch(new URLSearchParams('sort=relevance&format=exe&page=x'))).toMatchObject({
		sort: 'newest',
		format: null,
		page: 1
	});
});
