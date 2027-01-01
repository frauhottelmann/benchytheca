/** Small model files for tests */
import { crc32, deflateRawSync } from 'node:zlib';

type Point = [number, number, number];

/** Corners of the twelve triangles of a box */
export function boxTriangles([x, y, z]: Point, [ox, oy, oz]: Point = [0, 0, 0]): Point[] {
	const corner = (n: number): Point => [
		ox + (n & 1 ? x : 0),
		oy + (n & 2 ? y : 0),
		oz + (n & 4 ? z : 0)
	];
	return BOX.map(corner);
}
const BOX = [
	0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5,
	3, 7, 5
];

export function binaryStl(points: Point[], header = 'binary'): Buffer {
	const buffer = Buffer.alloc(84 + (points.length / 3) * 50);
	buffer.write(header);
	buffer.writeUInt32LE(points.length / 3, 80);
	points.forEach((point, i) => {
		const at = 84 + Math.floor(i / 3) * 50 + 12 + (i % 3) * 12;
		point.forEach((value, axis) => buffer.writeFloatLE(value, at + axis * 4));
	});
	return buffer;
}

export function textStl(points: Point[]): string {
	let text = 'solid vertex of a box\n';
	for (let i = 0; i < points.length; i += 3) {
		text += '  facet normal 0 0 0\n    outer loop\n';
		for (const point of points.slice(i, i + 3)) {
			text += `      vertex ${point.map((value) => value.toExponential(6)).join(' ')}\n`;
		}
		text += '    endloop\n  endfacet\n';
	}
	return `${text}endsolid\n`;
}

/** The content of a <mesh> element */
export function boxMesh([x, y, z]: Point): string {
	const vertices = Array.from(
		{ length: 8 },
		(_, n) => `<vertex x="${n & 1 ? x : 0}" y="${n & 2 ? y : 0}" z="${n & 4 ? z : 0}"/>`
	);
	const triangles = [];
	for (let i = 0; i < BOX.length; i += 3) {
		triangles.push(`<triangle v1="${BOX[i]}" v2="${BOX[i + 1]}" v3="${BOX[i + 2]}" pid="1"/>`);
	}
	return `<mesh><vertices>${vertices.join('')}</vertices><triangles>${triangles.join('')}</triangles></mesh>`;
}

export const modelXml = (resources: string, build: string, attributes = 'unit="millimeter"') =>
	`<?xml version="1.0" encoding="UTF-8"?>
<model ${attributes} xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"
	xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06">
	<resources>${resources}</resources><build>${build}</build>
</model>`;

export function threeMf(files: Record<string, string | Uint8Array>, thumbnail?: string): Buffer {
	const relationship = (type: string, target: string) =>
		`<Relationship Target="/${target}" Id="r${target.length}" Type="http://schemas.example/${type}"/>`;
	const rels = [
		relationship('3dmodel', '3D/3dmodel.model'),
		...(thumbnail ? [relationship('metadata/thumbnail', thumbnail)] : [])
	];
	return zip({ '_rels/.rels': `<Relationships>${rels.join('')}</Relationships>`, ...files });
}

/** `zip64` writes sizes and offsets the way some programs do even for small files. */
export function zip(files: Record<string, string | Uint8Array>, zip64 = false): Buffer {
	const local: Buffer[] = [];
	const central: Buffer[] = [];
	let offset = 0;
	for (const [name, content] of Object.entries(files)) {
		const raw = Buffer.from(content);
		const data = deflateRawSync(raw);
		const nameBytes = Buffer.from(name);
		const header = Buffer.alloc(30);
		header.writeUInt32LE(0x04034b50, 0);
		header.writeUInt16LE(8, 8);
		header.writeUInt32LE(crc32(raw), 14);
		header.writeUInt32LE(data.length, 18);
		header.writeUInt32LE(raw.length, 22);
		header.writeUInt16LE(nameBytes.length, 26);
		local.push(header, nameBytes, data);

		const extra = Buffer.alloc(zip64 ? 28 : 0);
		if (zip64) {
			extra.writeUInt16LE(1, 0);
			extra.writeUInt16LE(24, 2);
			[raw.length, data.length, offset].forEach((value, i) =>
				extra.writeBigUInt64LE(BigInt(value), 4 + i * 8)
			);
		}
		const entry = Buffer.alloc(46);
		entry.writeUInt32LE(0x02014b50, 0);
		entry.writeUInt16LE(8, 10);
		entry.writeUInt32LE(crc32(raw), 16);
		entry.writeUInt32LE(zip64 ? 0xffffffff : data.length, 20);
		entry.writeUInt32LE(zip64 ? 0xffffffff : raw.length, 24);
		entry.writeUInt16LE(nameBytes.length, 28);
		entry.writeUInt16LE(extra.length, 30);
		entry.writeUInt32LE(zip64 ? 0xffffffff : offset, 42);
		central.push(entry, nameBytes, extra);
		offset += 30 + nameBytes.length + data.length;
	}
	const directory = Buffer.concat(central);
	const count = Object.keys(files).length;
	const end64 = Buffer.alloc(zip64 ? 76 : 0);
	if (zip64) {
		end64.writeUInt32LE(0x06064b50, 0);
		end64.writeBigUInt64LE(BigInt(count), 32);
		end64.writeBigUInt64LE(BigInt(directory.length), 40);
		end64.writeBigUInt64LE(BigInt(offset), 48);
		end64.writeUInt32LE(0x07064b50, 56);
		end64.writeBigUInt64LE(BigInt(offset + directory.length), 64);
	}
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(zip64 ? 0xffff : count, 10);
	end.writeUInt32LE(zip64 ? 0xffffffff : directory.length, 12);
	end.writeUInt32LE(zip64 ? 0xffffffff : offset, 16);
	return Buffer.concat([...local, directory, end64, end]);
}

/** A PNG with a single transparent pixel */
export const tinyPng = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
	'base64'
);
