/** Triangles in millimetres, with Z pointing up */
export interface Mesh {
	positions: Float32Array<ArrayBuffer>;
	/** Without indices, every three positions are a triangle */
	indices?: Uint32Array<ArrayBuffer>;
	/** Without normals, every triangle is shown flat */
	normals?: Float32Array<ArrayBuffer>;
	min: Point;
	max: Point;
}

export type Point = [number, number, number];

export type MeshErrorCode = 'damaged' | 'connection' | 'signedOut' | 'stepUnsupported';

export class MeshError extends Error {
	constructor(
		readonly code: MeshErrorCode,
		options?: ErrorOptions
	) {
		super(code, options);
	}
}

/** Adds the bounds. Rejects meshes that cannot be shown. */
export function finishMesh(mesh: Omit<Mesh, 'min' | 'max'>): Mesh {
	const { positions, indices } = mesh;
	const min: Point = [Infinity, Infinity, Infinity];
	const max: Point = [-Infinity, -Infinity, -Infinity];
	if (indices) {
		// Only what is drawn counts, files may contain points that no triangle uses
		const points = positions.length / 3;
		for (const index of indices) {
			if (index >= points) throw new MeshError('damaged');
			extend(min, max, positions, index * 3);
		}
	} else {
		for (let at = 0; at < positions.length; at += 3) extend(min, max, positions, at);
	}
	if (![...min, ...max].every(Number.isFinite)) throw new MeshError('damaged');
	return { ...mesh, min, max };
}

function extend(min: Point, max: Point, positions: Float32Array, at: number): void {
	for (let axis = 0; axis < 3; axis++) {
		const value = positions[at + axis];
		if (value < min[axis]) min[axis] = value;
		if (value > max[axis]) max[axis] = value;
	}
}

export const sizeOf = ({ min, max }: Pick<Mesh, 'min' | 'max'>): Point => [
	max[0] - min[0],
	max[1] - min[1],
	max[2] - min[2]
];
