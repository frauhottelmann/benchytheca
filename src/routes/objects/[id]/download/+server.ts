import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { app } from '#lib/server/app.ts';
import { objects } from '#lib/server/db/schema.ts';
import { attachment, zipFiles } from '#lib/server/library/download.ts';
import { folderNameFor, objectPaths } from '#lib/server/library/objects.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	const { db, modelsDir } = app();
	const object = db
		.select()
		.from(objects)
		.where(eq(objects.id, Number(params.id)))
		.get();
	if (!object) error(404);

	const name = folderNameFor(object.title);
	const { paths, folder } = objectPaths(db, object.id);
	// Folders below the common one are kept, as files in different ones may have the same name
	const zip = await zipFiles(
		modelsDir,
		paths,
		(path) => `${name}/${path.slice(folder ? folder.length + 1 : 0)}`
	);
	return new Response(zip.body, {
		headers: {
			'Content-Type': 'application/zip',
			'Content-Length': String(zip.size),
			'Content-Disposition': attachment(`${name}.zip`),
			'Cache-Control': 'private, no-cache'
		}
	});
};
