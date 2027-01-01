import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { and, eq, isNull, lte, notExists } from 'drizzle-orm';
import { LARGE_FILE, type ModelFormat } from '#lib/formats.ts';
import { findRelated, listZip, readZipEntry, ZipError, type ReadRange } from '#lib/zip.ts';
import type { Db } from '../db/index.ts';
import { contents, models } from '../db/schema.ts';
import { openFile } from './walk.ts';

export interface Previews {
	db: Db;
	modelsDir: string;
	dataDir: string;
}

const MAX_EMBEDDED_BYTES = 10_000_000;

type ImageFormat = NonNullable<(typeof contents.$inferSelect)['preview']>;

/** Previews are named after the content of the file they show. */
const previewPath = (dataDir: string, checksum: string) =>
	join(dataDir, 'previews', checksum.slice(0, 2), checksum);

/** Judges by the content, as images come from files and browsers. */
export function imageFormatOf(bytes: Uint8Array): ImageFormat | undefined {
	const start = Buffer.from(bytes.subarray(0, 12)).toString('latin1');
	if (start.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
	if (start.startsWith('\xff\xd8\xff')) return 'jpeg';
	if (/^RIFF.{4}WEBP$/s.test(start)) return 'webp';
	return undefined;
}

/** Stores the image unless there is one already. Returns false if it is not an image. */
export async function storePreview(
	{ db, dataDir }: Pick<Previews, 'db' | 'dataDir'>,
	checksum: string,
	image: Uint8Array
): Promise<boolean> {
	const preview = imageFormatOf(image);
	if (!preview) return false;
	const known = db.select().from(contents).where(eq(contents.checksum, checksum)).get();
	if (known?.preview) return true;

	const path = previewPath(dataDir, checksum);
	const temporary = `${path}.${randomUUID()}.tmp`;
	await mkdir(dirname(path), { recursive: true });
	try {
		await writeFile(temporary, image);
		await rename(temporary, path);
	} catch (error) {
		await unlink(temporary).catch(() => {});
		throw error;
	}
	db.insert(contents)
		.values({ checksum, preview })
		.onConflictDoUpdate({ target: contents.checksum, set: { preview } })
		.run();
	return true;
}

export function storeSize(
	db: Db,
	checksum: string,
	size: { width: number; depth: number; height: number }
): void {
	db.insert(contents)
		.values({ checksum, ...size })
		.onConflictDoUpdate({ target: contents.checksum, set: size })
		.run();
}

export async function readPreview({ db, dataDir }: Pick<Previews, 'db' | 'dataDir'>, sum: string) {
	const known = db.select().from(contents).where(eq(contents.checksum, sum)).get();
	if (!known?.preview) return undefined;
	try {
		return { type: `image/${known.preview}`, image: await readFile(previewPath(dataDir, sum)) };
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		// For example after restoring only the database: lets the browser generate it again
		db.update(contents).set({ preview: null }).where(eq(contents.checksum, sum)).run();
		return undefined;
	}
}

/**
 * Takes over the preview image that slicers and CAD programs embed in 3MF files, for all files
 * that have not been looked at yet. Those without one still get an entry.
 */
export async function takeEmbeddedPreviews(
	{ db, modelsDir, dataDir }: Previews,
	{ signal, path }: { signal?: AbortSignal; path?: string } = {}
): Promise<void> {
	const known = db.select().from(contents).where(eq(contents.checksum, models.checksum));
	const files = db
		.select({ path: models.path, checksum: models.checksum })
		.from(models)
		.where(
			and(
				eq(models.format, '3mf'),
				isNull(models.missingSince),
				notExists(known),
				path ? eq(models.path, path) : undefined
			)
		)
		.groupBy(models.checksum)
		.all();

	for (const { path, checksum } of files) {
		if (signal?.aborted) return;
		try {
			const image = await readEmbedded(modelsDir, path);
			if (signal?.aborted) return;
			if (image === undefined) continue;
			if (image && (await storePreview({ db, dataDir }, checksum, image))) continue;
			db.insert(contents).values({ checksum }).onConflictDoNothing().run();
		} catch (error) {
			if (signal?.aborted) return;
			console.warn(`Could not store the preview of ${JSON.stringify(path)}:`, error);
		}
	}
}

/** Returns null when the file has no usable image, and undefined when it is gone. */
async function readEmbedded(root: string, path: string): Promise<Uint8Array | null | undefined> {
	const file = await openFile(root, path);
	if (!file) return undefined;
	try {
		const read: ReadRange = async (start, end) => {
			if (!(end - start <= MAX_EMBEDDED_BYTES)) throw new ZipError('Too large');
			const bytes = new Uint8Array(end - start);
			const { bytesRead } = await file.read(bytes, 0, bytes.length, start);
			return bytes.subarray(0, bytesRead);
		};
		const entries = await listZip(read, (await file.stat()).size);
		const [name = 'Metadata/thumbnail.png'] = await findRelated(
			read,
			entries,
			'/metadata/thumbnail'
		);
		const entry = entries.get(name);
		if (!entry || entry.size > MAX_EMBEDDED_BYTES) return null;
		return await readZipEntry(read, entry);
	} catch (error) {
		// Not a problem of the app: the file can still be found and downloaded
		console.warn(`No preview from ${JSON.stringify(path)}:`, (error as Error).message);
		return null;
	} finally {
		await file.close();
	}
}

/** Removes what belongs to contents that no model has any more, not even a missing one. */
export async function removeUnusedPreviews({ db, dataDir }: Pick<Previews, 'db' | 'dataDir'>) {
	const users = db.select().from(models).where(eq(models.checksum, contents.checksum));
	const unused = db.delete(contents).where(notExists(users)).returning().all();
	for (const { checksum, preview } of unused) {
		if (preview) await unlink(previewPath(dataDir, checksum)).catch(() => {});
	}
}

export interface PendingPreview {
	id: number;
	checksum: string;
	format: ModelFormat;
}

/** One model for each content without a preview. Very large files are left to the user. */
export function pendingPreviews(db: Db): PendingPreview[] {
	return db
		.select({ id: models.id, checksum: models.checksum, format: models.format })
		.from(models)
		.leftJoin(contents, eq(contents.checksum, models.checksum))
		.where(and(isNull(models.missingSince), isNull(contents.preview), lte(models.size, LARGE_FILE)))
		.groupBy(models.checksum)
		.orderBy(models.path)
		.all();
}
