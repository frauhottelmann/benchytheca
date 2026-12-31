import type { ModelFormat } from '../formats.ts';
import { MeshError, type Mesh } from './mesh.ts';
import type { WorkerMessage, WorkerRequest } from './worker.ts';

export interface LoadOptions {
	signal: AbortSignal;
	/** Called with equal values once the file is there and only has to be converted */
	onProgress?: (loaded: number, total: number) => void;
}

/** Downloads and converts a model in a worker of its own, which frees all memory at the end. */
export function loadMesh(
	id: number,
	format: ModelFormat,
	{ signal, onProgress }: LoadOptions
): Promise<Mesh> {
	const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
	return new Promise<Mesh>((resolve, reject) => {
		signal.throwIfAborted();
		signal.addEventListener('abort', () => reject(signal.reason));
		worker.onerror = (event) => reject(new MeshError('damaged', { cause: event.message }));
		worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
			if (data.type === 'progress') onProgress?.(data.loaded, data.total);
			else if (data.type === 'done') resolve(data.mesh);
			else reject(new MeshError(data.code));
		};
		const request: WorkerRequest = { url: `/models/${id}/file`, format };
		worker.postMessage(request);
	}).finally(() => worker.terminate());
}
