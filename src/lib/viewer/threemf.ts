import { findRelated, listZip, readZipEntry, type ReadRange } from '../zip.ts';
import { Floats, Integers, isSpace, parseNumber } from './bytes.ts';
import { finishMesh, MeshError, type Mesh } from './mesh.ts';

/** Rows of a 4x3 matrix, as they are written in the file */
type Transform = number[];

interface Reference {
	/** File within the 3MF, if it is another one */
	path?: string;
	id: string;
	transform?: Transform;
}

interface MeshObject {
	positions: Float32Array;
	indices: Uint32Array;
	components: Reference[];
}

interface Part {
	/** Millimetres per unit */
	scale: number;
	objects: Map<string, MeshObject>;
	items: Reference[];
}

const UNITS: Record<string, number> = {
	micron: 0.001,
	millimeter: 1,
	centimeter: 10,
	inch: 25.4,
	foot: 304.8,
	meter: 1000
};

/** Reads the triangles of a 3MF file, including parts in separate files as slicers write them. */
export async function parse3mf(bytes: Uint8Array<ArrayBuffer>): Promise<Mesh> {
	const read: ReadRange = (start, end) => bytes.subarray(start, end);
	const entries = await listZip(read, bytes.length);
	const parts = new Map<string, Part>();

	const load = async (path: string): Promise<Part> => {
		const known = parts.get(path);
		if (known) return known;
		const entry = entries.get(path);
		if (!entry) throw new MeshError('damaged');
		const part = parsePart(await readZipEntry(read, entry));
		parts.set(path, part);
		return part;
	};

	const [main = [...entries.keys()].find((name) => name.toLowerCase().endsWith('.model'))] =
		await findRelated(read, entries, '/3dmodel');
	if (!main) throw new MeshError('damaged');
	const root = await load(main);

	const placed: { object: MeshObject; transform: Transform }[] = [];
	const place = async (path: string, { id, transform }: Reference, outer: Transform, depth = 0) => {
		const part = await load(path);
		const object = part.objects.get(id);
		// The depth also ends references that go in circles
		if (!object || depth > 32) throw new MeshError('damaged');
		const combined = transform ? multiply(transform, outer) : outer;
		if (object.indices.length) placed.push({ object, transform: combined });
		for (const component of object.components) {
			await place(component.path ?? path, component, combined, depth + 1);
		}
	};

	const scale = [root.scale, 0, 0, 0, root.scale, 0, 0, 0, root.scale, 0, 0, 0];
	for (const item of root.items) await place(item.path ?? main, item, scale);
	if (!placed.length) {
		// Some programs leave out the list of what is to be printed
		for (const object of root.objects.values()) placed.push({ object, transform: scale });
	}
	return merge(placed);
}

/** The transform that first applies `inner`, then `outer` */
function multiply(inner: Transform, outer: Transform): Transform {
	const result = [];
	for (let row = 0; row < 4; row++) {
		for (let column = 0; column < 3; column++) {
			let sum = row === 3 ? outer[9 + column] : 0;
			for (let n = 0; n < 3; n++) sum += inner[row * 3 + n] * outer[n * 3 + column];
			result.push(sum);
		}
	}
	return result;
}

function merge(placed: { object: MeshObject; transform: Transform }[]): Mesh {
	const total = (key: 'positions' | 'indices') =>
		placed.reduce((sum, { object }) => sum + object[key].length, 0);
	const positions = new Float32Array(total('positions'));
	const indices = new Uint32Array(total('indices'));
	let point = 0;
	let index = 0;
	for (const { object, transform: t } of placed) {
		const first = point / 3;
		const from = object.positions;
		// An index beyond the own points would otherwise reach into the next object
		const count = from.length / 3;
		for (const i of object.indices) {
			if (i >= count) throw new MeshError('damaged');
			indices[index++] = first + i;
		}
		for (let at = 0; at < from.length; at += 3) {
			const x = from[at];
			const y = from[at + 1];
			const z = from[at + 2];
			positions[point++] = x * t[0] + y * t[3] + z * t[6] + t[9];
			positions[point++] = x * t[1] + y * t[4] + z * t[7] + t[10];
			positions[point++] = x * t[2] + y * t[5] + z * t[8] + t[11];
		}
	}
	return finishMesh({ positions, indices });
}

const LESS_THAN = 60;
const GREATER_THAN = 62;
const SLASH = 47;
const COLON = 58;
const EQUALS = 61;

/**
 * Goes through the XML once without building a document, which would need many times the memory
 * of the file. Also, workers have no DOMParser.
 */
function parsePart(bytes: Uint8Array): Part {
	const decoder = new TextDecoder();
	const part: Part = { scale: 1, objects: new Map(), items: [] };
	let object: MeshObject | undefined;
	let points = new Floats();
	let triangles = new Integers();

	const finishObject = () => {
		if (!object) return;
		object.positions = points.finish();
		object.indices = triangles.finish();
		points = new Floats();
		triangles = new Integers();
		object = undefined;
	};

	const numbers = [NaN, NaN, NaN];
	/** Reads x, y, z or v1, v2, v3 */
	const readNumbers = (at: number, isTriangle: boolean) => {
		numbers.fill(NaN);
		at = eachAttribute(bytes, at, (nameStart, nameEnd, start, end) => {
			if (nameEnd - nameStart !== (isTriangle ? 2 : 1)) return;
			if (isTriangle && bytes[nameStart] !== 118) return;
			const axis = bytes[nameEnd - 1] - (isTriangle ? 49 : 120);
			if (axis >= 0 && axis < 3) numbers[axis] = parseNumber(bytes, start, end);
		});
		if (Number.isNaN(numbers[0] + numbers[1] + numbers[2])) throw new MeshError('damaged');
		return at;
	};
	const readTexts = (at: number) => {
		const texts: Record<string, string> = {};
		const end = eachAttribute(bytes, at, (nameStart, nameEnd, start, end) => {
			const name = decoder.decode(bytes.subarray(nameStart, nameEnd));
			texts[name.slice(name.indexOf(':') + 1)] = decoder.decode(bytes.subarray(start, end));
		});
		return { texts, end };
	};

	let at = 0;
	while ((at = bytes.indexOf(LESS_THAN, at)) !== -1) {
		let start = ++at;
		if (startsWith(bytes, at, '!--')) {
			at = indexOf(bytes, '-->', at + 3);
			if (at === -1) break;
			continue;
		}
		if (bytes[at] === SLASH) start = ++at;
		const closing = start > 0 && bytes[start - 1] === SLASH;
		for (; at < bytes.length; at++) {
			const code = bytes[at];
			if (code === COLON) start = at + 1;
			else if (code === GREATER_THAN || code === SLASH || isSpace(code)) break;
		}

		const length = at - start;
		if (length === 6 && !closing && startsWith(bytes, start, 'vertex')) {
			at = readNumbers(at, false);
			points.push(numbers[0], numbers[1], numbers[2]);
		} else if (length === 8 && !closing && startsWith(bytes, start, 'triangle')) {
			at = readNumbers(at, true);
			triangles.push(numbers[0], numbers[1], numbers[2]);
		} else {
			const name = decoder.decode(bytes.subarray(start, at));
			if (closing) {
				if (name === 'object') finishObject();
				continue;
			}
			if (!['model', 'object', 'component', 'item'].includes(name)) continue;
			const { texts, end } = readTexts(at);
			at = end;
			if (name === 'model') part.scale = UNITS[texts.unit ?? 'millimeter'] ?? 1;
			else if (name === 'object') {
				finishObject();
				object = { positions: new Float32Array(), indices: new Uint32Array(), components: [] };
				part.objects.set(texts.id, object);
				if (bytes[at - 1] === SLASH) finishObject();
			} else {
				const reference = {
					id: texts.objectid,
					path: texts.path?.replace(/^\//, ''),
					transform: parseTransform(texts.transform)
				};
				if (name === 'item') part.items.push(reference);
				else object?.components.push(reference);
			}
		}
	}
	finishObject();
	return part;
}

function parseTransform(text: string | undefined): Transform | undefined {
	if (text === undefined) return undefined;
	const values = text.trim().split(/\s+/).map(Number);
	if (values.length !== 12 || !values.every(Number.isFinite)) throw new MeshError('damaged');
	return values;
}

/** Calls back with the positions of names and values. Returns the position of the closing '>'. */
function eachAttribute(
	bytes: Uint8Array,
	at: number,
	callback: (nameStart: number, nameEnd: number, start: number, end: number) => void
): number {
	for (;;) {
		while (isSpace(bytes[at]) || bytes[at] === SLASH) at++;
		if (at >= bytes.length) throw new MeshError('damaged');
		if (bytes[at] === GREATER_THAN) return at;
		const nameStart = at;
		while (at < bytes.length && bytes[at] !== EQUALS && !isSpace(bytes[at])) at++;
		const nameEnd = at;
		while (isSpace(bytes[at]) || bytes[at] === EQUALS) at++;
		const start = at + 1;
		at = bytes.indexOf(bytes[at], start);
		if (at === -1) throw new MeshError('damaged');
		callback(nameStart, nameEnd, start, at++);
	}
}

function startsWith(bytes: Uint8Array, at: number, text: string): boolean {
	for (let i = 0; i < text.length; i++) if (bytes[at + i] !== text.charCodeAt(i)) return false;
	return true;
}

function indexOf(bytes: Uint8Array, text: string, at: number): number {
	while ((at = bytes.indexOf(text.charCodeAt(0), at)) !== -1) {
		if (startsWith(bytes, at, text)) return at;
		at++;
	}
	return -1;
}
