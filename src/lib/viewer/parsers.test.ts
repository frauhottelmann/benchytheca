import { describe, expect, it } from 'vitest';
import {
	binaryStl,
	boxMesh,
	boxTriangles,
	modelXml,
	textStl,
	threeMf,
	zip
} from '../testing/files.ts';
import { listZip, readZipEntry } from '../zip.ts';
import { parseNumber } from './bytes.ts';
import { sizeOf, type Mesh } from './mesh.ts';
import { parseStl } from './stl.ts';
import { parse3mf } from './threemf.ts';

const triangles = (mesh: Mesh) => (mesh.indices ?? mesh.positions).length / (mesh.indices ? 3 : 9);
const rounded = (mesh: Mesh) => ({
	size: sizeOf(mesh).map((value) => Math.round(value * 1000) / 1000),
	min: mesh.min.map((value) => Math.round(value * 1000) / 1000),
	triangles: triangles(mesh)
});
const bytesOf = (content: string | Uint8Array) => new Uint8Array(Buffer.from(content));

it('reads numbers like JavaScript does', () => {
	for (const text of [
		...['0', '-0', '1', '+1.5', '-12.25', '.5', '5.', '1e3', '1.5E-3', '-2.5e+02', '0.1'],
		...['123456.789', '3.4028235e38', '1.17549435e-38', '0.30000000000000004441', '1e-30'],
		...['123456789012345678901234567890', '0.000000000000000000000000001234']
	]) {
		const bytes = bytesOf(`x${text}y`);
		const value = parseNumber(bytes, 1, 1 + text.length);
		expect(Math.fround(value), text).toBe(Math.fround(Number(text)));
	}
	for (const text of ['', '-', '.', 'abc', '1x', '1e', '1e+', '1e5x', '1.2.3', 'nan', 'inf']) {
		expect(parseNumber(bytesOf(text), 0, text.length), text).toBeNaN();
	}
});

describe('STL', () => {
	const box = boxTriangles([10, 20.5, 30], [-5, 100, 0]);
	const expected = { size: [10, 20.5, 30], min: [-5, 100, 0], triangles: 12 };

	it('reads both variants', () => {
		expect(rounded(parseStl(binaryStl(box)))).toEqual(expected);
		expect(rounded(parseStl(bytesOf(textStl(box))))).toEqual(expected);
		expect(rounded(parseStl(bytesOf(textStl(box).toUpperCase().replaceAll('\n', '\r\n'))))).toEqual(
			expected
		);
	});

	it('is not misled by a binary file that calls itself solid', () => {
		expect(rounded(parseStl(binaryStl(box, 'solid facet')))).toEqual(expected);
		const longer = Buffer.concat([binaryStl(box, 'solid x'), Buffer.alloc(7)]);
		expect(rounded(parseStl(longer))).toEqual(expected);
	});

	it.each([
		['nothing', Buffer.alloc(0)],
		['another kind of file', Buffer.from('hello '.repeat(50))],
		['a file that is cut off', binaryStl(box).subarray(0, 400)],
		['a text that is cut off', Buffer.from(textStl(box).slice(0, 500))],
		['no triangles', binaryStl([])],
		['broken numbers', Buffer.from(textStl(box).replace('vertex 5.0', 'vertex x5.0'))],
		['infinite size', binaryStl(boxTriangles([Infinity, 1, 1]))]
	])('rejects %s', (_, content) => {
		expect(() => parseStl(content)).toThrow('damaged');
	});
});

describe('3MF', () => {
	const parse = async (files: Record<string, string>) =>
		rounded(await parse3mf(bytesOf(threeMf(files)) as Uint8Array<ArrayBuffer>));
	const main = (resources: string, build: string, attributes?: string) =>
		parse({ '3D/3dmodel.model': modelXml(resources, build, attributes) });
	const box = `<object id="1" type="model">${boxMesh([10, 20, 30])}</object>`;

	it('reads objects and units', async () => {
		expect(await main(box, '<item objectid="1"/>')).toEqual({
			size: [10, 20, 30],
			min: [0, 0, 0],
			triangles: 12
		});
		expect((await main(box, '<item objectid="1"/>', "unit='inch'")).size).toEqual([254, 508, 762]);
		expect((await main(box, '<item objectid="1"/>', '')).size).toEqual([10, 20, 30]);
	});

	it('places items and nested components', async () => {
		// A quarter turn around Z, then moved
		const turned = 'transform="0 1 0 -1 0 0 0 0 1 100 0 5"';
		expect(await main(box, `<item objectid="1" ${turned}/>`)).toEqual({
			size: [20, 10, 30],
			min: [80, 0, 5],
			triangles: 12
		});
		const pair = `<object id="2"><components>
			<component objectid="1"/>
			<component objectid="1" transform="1 0 0 0 1 0 0 0 1 50 0 0"/>
		</components></object>`;
		expect(await main(box + pair, `<item objectid="2" ${turned}/>`)).toEqual({
			size: [20, 60, 30],
			min: [80, 0, 5],
			triangles: 24
		});
	});

	it('reads parts in separate files, as Bambu Studio and PrusaSlicer write them', async () => {
		const assembly = `<object id="8" p:UUID="x" type="model"><components>
			<component p:path="/3D/Objects/object_1.model" objectid="1" transform="2 0 0 0 1 0 0 0 1 0 0 0"/>
		</components></object>`;
		expect(
			await parse({
				'3D/3dmodel.model': modelXml(assembly, '<item objectid="8" printable="1"/>'),
				'3D/Objects/object_1.model': modelXml(box, '')
			})
		).toMatchObject({ size: [20, 20, 30], triangles: 12 });
	});

	it('copes with prefixes, comments, line breaks and unusual spacing', async () => {
		const prefixed = box
			.replace(/<(\/?)(\w+)/g, '<$1m:$2')
			.replaceAll('<m:vertex x=', '<!-- <vertex x="999" --><m:vertex\n\tx = ')
			.replaceAll('"', "'");
		expect(await main(prefixed, '<item objectid="1"></item>')).toMatchObject({
			size: [10, 20, 30],
			triangles: 12
		});
	});

	it('shows all objects when nothing is marked for printing', async () => {
		expect(await main(box, '')).toMatchObject({ size: [10, 20, 30] });
	});

	it.each([
		[
			'references in circles',
			'<object id="1"><components><component objectid="1"/></components></object>',
			'<item objectid="1"/>'
		],
		['unknown objects', '', '<item objectid="7"/>'],
		[
			'points that do not exist',
			'<object id="1"><mesh><vertices/><triangles><triangle v1="0" v2="1" v3="2"/></triangles></mesh></object>',
			'<item objectid="1"/>'
		],
		[
			'missing coordinates',
			'<object id="1"><mesh><vertices><vertex x="1" y="1"/></vertices></mesh></object>',
			'<item objectid="1"/>'
		],
		['an empty model', '', '']
	])('rejects %s', async (_, resources, build) => {
		await expect(main(resources, build)).rejects.toThrow('damaged');
	});

	it('rejects files that are not a ZIP or cut off', async () => {
		const file = threeMf({ '3D/3dmodel.model': modelXml(box, '<item objectid="1"/>') });
		for (const content of [Buffer.from('hello'), Buffer.alloc(0), file.subarray(0, -40)]) {
			await expect(parse3mf(bytesOf(content) as Uint8Array<ArrayBuffer>)).rejects.toThrow();
		}
	});
});

describe('ZIP', () => {
	const open = async (buffer: Buffer) => {
		const read = (start: number, end: number) => new Uint8Array(buffer).subarray(start, end);
		return { read, entries: await listZip(read, buffer.length) };
	};

	it.each([false, true])('reads entries (ZIP64: %s)', async (zip64) => {
		const { read, entries } = await open(zip({ 'a.txt': 'eins', 'ö/b.txt': 'zwei' }, zip64));
		expect([...entries.keys()]).toEqual(['a.txt', 'ö/b.txt']);
		const content = await readZipEntry(read, entries.get('ö/b.txt')!);
		expect(new TextDecoder().decode(content)).toBe('zwei');
	});

	it('does not expand more than announced', async () => {
		const { read, entries } = await open(zip({ a: 'x'.repeat(100_000) }));
		const entry = { ...entries.get('a')!, size: 10 };
		await expect(readZipEntry(read, entry)).rejects.toThrow('larger than announced');
	});
});
