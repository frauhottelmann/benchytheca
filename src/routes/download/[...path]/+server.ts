import { error } from '@sveltejs/kit';
import { nameOf, parentOf } from '#lib/paths.ts';
import { app } from '#lib/server/app.ts';
import { folderExists, modelPathsBelow } from '#lib/server/library/browse.ts';
import { attachment, zipFiles } from '#lib/server/library/download.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	const { db, modelsDir } = app();
	const folder = params.path;
	if (!folderExists(db, folder)) error(404);

	// Keep the folder itself as the top level, so that extracting does not scatter files
	const parent = parentOf(folder);
	const zip = await zipFiles(modelsDir, modelPathsBelow(db, folder), (path) =>
		folder ? path.slice(parent ? parent.length + 1 : 0) : `models/${path}`
	);
	return new Response(zip.body, {
		headers: {
			'Content-Type': 'application/zip',
			'Content-Length': String(zip.size),
			'Content-Disposition': attachment(`${nameOf(folder) || 'models'}.zip`),
			'Cache-Control': 'private, no-cache'
		}
	});
};
