/** Reads single files out of a ZIP without loading all of it. Works in browsers and in Node. */

/** Returns the bytes from `start` up to `end`, fewer only at the end of the file */
export type ReadRange = (
	start: number,
	end: number
) => Uint8Array<ArrayBuffer> | Promise<Uint8Array<ArrayBuffer>>;

export interface ZipEntry {
	method: number;
	compressedSize: number;
	size: number;
	/** Start of the local header */
	offset: number;
}

const END = 0x06054b50;
const END_64 = 0x06064b50;
const LOCATOR_64 = 0x07064b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const MAX_COMMENT = 0xffff;

export class ZipError extends Error {}

const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const big = (data: DataView, offset: number) => Number(data.getBigUint64(offset, true));

export async function listZip(read: ReadRange, size: number): Promise<Map<string, ZipEntry>> {
	const tail = view(await read(Math.max(0, size - MAX_COMMENT - 42), size));
	let end = tail.byteLength - 22;
	while (end >= 0 && tail.getUint32(end, true) !== END) end--;
	if (end < 0) throw new ZipError('Not a ZIP file');

	let count = tail.getUint16(end + 10, true);
	let length = tail.getUint32(end + 12, true);
	let start = tail.getUint32(end + 16, true);
	if (end >= 20 && tail.getUint32(end - 20, true) === LOCATOR_64) {
		const at = big(tail, end - 12);
		const end64 = view(await read(at, at + 56));
		if (end64.byteLength < 56 || end64.getUint32(0, true) !== END_64) {
			throw new ZipError('Damaged ZIP64 directory');
		}
		count = big(end64, 32);
		length = big(end64, 40);
		start = big(end64, 48);
	}
	if (start + length > size) throw new ZipError('Incomplete ZIP file');

	const bytes = await read(start, start + length);
	const directory = view(bytes);
	const entries = new Map<string, ZipEntry>();
	for (let i = 0, at = 0; i < count; i++) {
		if (at + 46 > length || directory.getUint32(at, true) !== CENTRAL) {
			throw new ZipError('Damaged directory');
		}
		const nameEnd = at + 46 + directory.getUint16(at + 28, true);
		const extraEnd = nameEnd + directory.getUint16(at + 30, true);
		const entry = {
			method: directory.getUint16(at + 10, true),
			compressedSize: directory.getUint32(at + 20, true),
			size: directory.getUint32(at + 24, true),
			offset: directory.getUint32(at + 42, true)
		};
		readExtra64(directory, nameEnd, Math.min(extraEnd, length), entry);
		entries.set(new TextDecoder().decode(bytes.subarray(at + 46, nameEnd)), entry);
		at = extraEnd + directory.getUint16(at + 32, true);
	}
	return entries;
}

/** Fills in the values that did not fit into the ordinary fields */
function readExtra64(data: DataView, at: number, end: number, entry: ZipEntry): void {
	while (at + 4 <= end) {
		const id = data.getUint16(at, true);
		const next = at + 4 + data.getUint16(at + 2, true);
		if (id === 1) {
			at += 4;
			for (const key of ['size', 'compressedSize', 'offset'] as const) {
				if (entry[key] !== 0xffffffff || at + 8 > Math.min(next, end)) continue;
				entry[key] = big(data, at);
				at += 8;
			}
			return;
		}
		at = next;
	}
}

export async function readZipEntry(
	read: ReadRange,
	entry: ZipEntry
): Promise<Uint8Array<ArrayBuffer>> {
	const header = view(await read(entry.offset, entry.offset + 30));
	if (header.byteLength < 30 || header.getUint32(0, true) !== LOCAL) {
		throw new ZipError('Damaged entry');
	}
	const start = entry.offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
	const raw = await read(start, start + entry.compressedSize);
	if (raw.byteLength !== entry.compressedSize) throw new ZipError('Incomplete entry');
	if (entry.method === 0) return raw;
	if (entry.method !== 8) throw new ZipError(`Unknown compression method ${entry.method}`);

	// The announced size also limits how much a manipulated file can expand to
	const content = new Uint8Array(entry.size);
	let length = 0;
	const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
	const reader = stream.getReader();
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		if (length + value.byteLength > entry.size) {
			reader.cancel().catch(() => {});
			throw new ZipError('Entry is larger than announced');
		}
		content.set(value, length);
		length += value.byteLength;
	}
	if (length !== entry.size) throw new ZipError('Incomplete entry');
	return content;
}

/**
 * The targets of a 3MF relationship type, for example '/3dmodel'. They name the main parts of the
 * file and do not have to follow any naming scheme.
 */
export async function findRelated(
	read: ReadRange,
	entries: Map<string, ZipEntry>,
	type: string
): Promise<string[]> {
	const entry = entries.get('_rels/.rels');
	if (!entry) return [];
	const xml = new TextDecoder().decode(await readZipEntry(read, entry));
	const targets = [];
	for (const [tag] of xml.matchAll(/<(?:\w+:)?Relationship\s[^>]*>/g)) {
		const attribute = (name: string) =>
			new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag);
		const [, a, b] = attribute('Type') ?? [];
		const [, c, d] = attribute('Target') ?? [];
		const target = (c ?? d ?? '').replace(/^\//, '');
		if ((a ?? b ?? '').endsWith(type) && entries.has(target)) targets.push(target);
	}
	return targets;
}
