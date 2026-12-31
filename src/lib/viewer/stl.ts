import { Floats, isSpace, parseNumber } from './bytes.ts';
import { finishMesh, MeshError, type Mesh } from './mesh.ts';

const HEADER = 84;
const TRIANGLE = 50;

export function parseStl(bytes: Uint8Array): Mesh {
	const positions = isText(bytes) ? parseText(bytes) : parseBinary(bytes);
	return finishMesh({ positions });
}

function isText(bytes: Uint8Array): boolean {
	if (bytes.length >= HEADER && bytes.length === HEADER + countIn(bytes) * TRIANGLE) return false;
	// Binary files may start with "solid" as well
	const start = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
	return /^\s*solid\b/i.test(start) && /\b(facet|endsolid)\b/i.test(start);
}

const viewOf = (bytes: Uint8Array) =>
	new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const countIn = (bytes: Uint8Array) => viewOf(bytes).getUint32(80, true);

function parseBinary(bytes: Uint8Array) {
	if (bytes.length < HEADER) throw new MeshError('damaged');
	const count = countIn(bytes);
	if (HEADER + count * TRIANGLE > bytes.length) throw new MeshError('damaged');
	const view = viewOf(bytes);
	const positions = new Float32Array(count * 9);
	let to = 0;
	for (let i = 0; i < count; i++) {
		// The normal in front of the corners is often wrong and not needed
		let from = HEADER + i * TRIANGLE + 12;
		for (let n = 0; n < 9; n++, from += 4) positions[to++] = view.getFloat32(from, true);
	}
	return positions;
}

function parseText(bytes: Uint8Array) {
	const positions = new Floats();
	const corner = [0, 0, 0];
	// The first line may contain any name. After it, "vertex" is the only keyword with a "v".
	for (let at = nextV(bytes, Math.max(0, bytes.indexOf(10))); at !== -1; at = nextV(bytes, at)) {
		if ((at > 0 && !isSpace(bytes[at - 1])) || !isVertex(bytes, at)) {
			at++;
			continue;
		}
		at += 6;
		for (let axis = 0; axis < 3; axis++) {
			while (isSpace(bytes[at])) at++;
			const start = at;
			while (at < bytes.length && !isSpace(bytes[at])) at++;
			corner[axis] = parseNumber(bytes, start, at);
		}
		if (corner.some(Number.isNaN)) throw new MeshError('damaged');
		positions.push(corner[0], corner[1], corner[2]);
	}
	if (positions.length % 9 !== 0) throw new MeshError('damaged');
	return positions.finish();
}

function nextV(bytes: Uint8Array, at: number): number {
	for (; at < bytes.length; at++) if ((bytes[at] | 32) === 118) return at;
	return -1;
}

function isVertex(bytes: Uint8Array, at: number): boolean {
	const word = 'vertex';
	for (let i = 1; i < 6; i++) if ((bytes[at + i] | 32) !== word.charCodeAt(i)) return false;
	return isSpace(bytes[at + 6]);
}
