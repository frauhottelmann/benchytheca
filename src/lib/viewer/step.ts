import { OcctKernel } from 'occt-wasm';
import wasmUrl from 'occt-wasm/dist/occt-wasm.wasm?url';
import { finishMesh, MeshError, type Mesh } from './mesh.ts';

/** The only place that knows the STEP library, so that it can be replaced. */
export async function parseStep(bytes: Uint8Array<ArrayBuffer>): Promise<Mesh> {
	const { buffer } = bytes;
	const kernel = await loadKernel();
	try {
		const shape = kernel.importStep(buffer);
		const { xmin, ymin, zmin, xmax, ymax, zmax } = kernel.getBoundingBox(shape, { precise: false });
		const diagonal = Math.hypot(xmax - xmin, ymax - ymin, zmax - zmin);
		// Fine enough to look round and to measure, but not finer than needed for large parts
		const linearDeflection = Math.min(Math.max(diagonal / 2000, 0.005), 0.1);
		const { positions, normals, indices } = kernel.tessellate(shape, {
			linearDeflection,
			angularDeflection: 0.35
		});
		return finishMesh({
			positions: positions as Float32Array<ArrayBuffer>,
			normals: normals as Float32Array<ArrayBuffer>,
			indices: indices as Uint32Array<ArrayBuffer>
		});
	} catch (cause) {
		if (cause instanceof MeshError) throw cause;
		throw new MeshError('damaged', { cause });
	}
}

async function loadKernel(): Promise<OcctKernel> {
	const wasm = await fetch(wasmUrl)
		.then((response) => {
			if (!response.ok) throw new Error(`Status ${response.status}`);
			return response.arrayBuffer();
		})
		.catch((cause) => {
			throw new MeshError('connection', { cause });
		});
	try {
		return await OcctKernel.init({ wasm });
	} catch (cause) {
		// Older browsers lack parts of WebAssembly that the library needs
		throw new MeshError('stepUnsupported', { cause });
	}
}
