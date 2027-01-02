import type { FileHandle } from 'node:fs/promises';
import { predictLength, makeZip } from 'client-zip';
import { eq } from 'drizzle-orm';
import { nameOf } from '#lib/paths.ts';
import type { Db } from '../db/index.ts';
import { models } from '../db/schema.ts';
import { openFile, statFile } from './walk.ts';

const CONTENT_TYPES = { stl: 'model/stl', '3mf': 'model/3mf', step: 'model/step' };

/** The file of a model as a download, or undefined if there is none */
export async function sendModel(
	{ db, modelsDir }: { db: Db; modelsDir: string },
	id: number,
	request: Request
): Promise<Response | undefined> {
	const model = db.select().from(models).where(eq(models.id, id)).get();
	const file = model && (await openFile(modelsDir, model.path));
	if (!file) return;

	const { size } = await file.stat();
	const headers: Record<string, string> = {
		'Content-Type': CONTENT_TYPES[model.format],
		'Content-Length': String(size),
		'Content-Disposition': attachment(nameOf(model.path)),
		'Cache-Control': 'private, no-cache',
		'Accept-Ranges': 'bytes'
	};
	if (request.method === 'HEAD') {
		await file.close();
		return new Response(null, { headers });
	}
	// Only what is needed to go on with a paused download. Other ranges get the whole file. So do
	// requests with If-Range, as there is nothing to compare with.
	const range = !request.headers.has('if-range') && request.headers.get('range');
	const start = Number((range && /^bytes=(\d{1,15})-$/.exec(range)?.[1]) || 0);
	if (start === 0) return new Response(streamFile(file), { headers });
	if (start >= size) {
		await file.close();
		return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
	}
	headers['Content-Length'] = String(size - start);
	headers['Content-Range'] = `bytes ${start}-${size - 1}/${size}`;
	return new Response(streamFile(file, start), { status: 206, headers });
}

/** Browsers save the response under `name` instead of displaying it. */
export function attachment(name: string): string {
	// The plain name is only read by very old clients, everything else uses the encoded one
	const plain = name.replace(/[^\x20-\x7e]|["\\%]/g, '_');
	const encoded = encodeURIComponent(name.toWellFormed()).replace(
		/['()*]/g,
		(char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
	);
	return `attachment; filename="${plain}"; filename*=UTF-8''${encoded}`;
}

/** Reads the file only as fast as the client takes it, and closes it at the end or on cancel. */
export function streamFile(
	file: FileHandle,
	position = 0
): ReadableStream<Uint8Array<ArrayBuffer>> {
	return new ReadableStream(
		{
			async pull(controller) {
				try {
					const chunk = new Uint8Array(256 * 1024);
					const { bytesRead, buffer } = await file.read(chunk, { position });
					position += bytesRead;
					if (bytesRead > 0) return controller.enqueue(buffer.subarray(0, bytesRead));
				} catch (error) {
					await file.close();
					throw error;
				}
				await file.close();
				controller.close();
			},
			cancel: () => file.close()
		},
		{ highWaterMark: 0 }
	);
}

/** Streams the files as a ZIP without compressing them. Files that are gone are left out. */
export async function zipFiles(root: string, paths: string[], nameInZip: (path: string) => string) {
	const entries: { path: string; name: string; size: number; lastModified: Date }[] = [];
	for (const path of paths) {
		try {
			const { size, mtime } = await statFile(root, path);
			entries.push({ path, name: nameInZip(path), size, lastModified: new Date(mtime) });
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		}
	}

	async function* contents() {
		for (const { path, ...entry } of entries) {
			const file = await openFile(root, path);
			// Breaks off the download, which is better than a ZIP that silently lacks a file
			if (!file) throw new Error(`${path} disappeared during the download`);
			yield { ...entry, input: streamFile(file) };
		}
	}
	return { size: predictLength(entries), body: makeZip(contents()) };
}
