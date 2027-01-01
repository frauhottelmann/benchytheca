import type { FileHandle } from 'node:fs/promises';
import { predictLength, makeZip } from 'client-zip';
import { openFile, statFile } from './walk.ts';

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
export function streamFile(file: FileHandle): ReadableStream<Uint8Array<ArrayBuffer>> {
	return new ReadableStream(
		{
			async pull(controller) {
				try {
					const { bytesRead, buffer } = await file.read(new Uint8Array(256 * 1024));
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
