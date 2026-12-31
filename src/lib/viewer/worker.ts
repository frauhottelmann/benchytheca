import type { ModelFormat } from '../formats.ts';
import { MeshError, type Mesh, type MeshErrorCode } from './mesh.ts';

export interface WorkerRequest {
	url: string;
	format: ModelFormat;
}

export type WorkerMessage =
	| { type: 'progress'; loaded: number; total: number }
	| { type: 'done'; mesh: Mesh }
	| { type: 'failed'; code: MeshErrorCode };

const send = (message: WorkerMessage, transfer: Transferable[] = []) =>
	self.postMessage(message, { transfer });

// Loaded on demand, above all because of the large STEP library
const PARSERS: Record<ModelFormat, () => Promise<(bytes: Uint8Array<ArrayBuffer>) => unknown>> = {
	stl: async () => (await import('./stl.ts')).parseStl,
	'3mf': async () => (await import('./threemf.ts')).parse3mf,
	step: async () => (await import('./step.ts')).parseStep
};

self.onmessage = async ({ data: { url, format } }: MessageEvent<WorkerRequest>) => {
	try {
		const [parse, bytes] = await Promise.all([PARSERS[format](), download(url)]);
		const mesh = (await parse(bytes)) as Mesh;
		const buffers = [mesh.positions, mesh.indices, mesh.normals].flatMap((a) => a?.buffer ?? []);
		send({ type: 'done', mesh }, buffers);
	} catch (error) {
		console.warn(error);
		send({ type: 'failed', code: error instanceof MeshError ? error.code : 'damaged' });
	}
};

async function download(url: string): Promise<Uint8Array<ArrayBuffer>> {
	try {
		const response = await fetch(url);
		if (response.redirected) throw new MeshError('signedOut');
		if (!response.ok) throw new Error(`Status ${response.status}`);
		const total = Number(response.headers.get('Content-Length'));
		const bytes = new Uint8Array(total);
		const reader = response.body!.getReader();
		let loaded = 0;
		let reported = 0;
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			bytes.set(value, loaded);
			loaded += value.byteLength;
			if (loaded - reported > total / 100) {
				reported = loaded;
				send({ type: 'progress', loaded, total });
			}
		}
		if (loaded !== total) throw new Error('Incomplete');
		send({ type: 'progress', loaded, total });
		return bytes;
	} catch (cause) {
		throw cause instanceof MeshError ? cause : new MeshError('connection', { cause });
	}
}
