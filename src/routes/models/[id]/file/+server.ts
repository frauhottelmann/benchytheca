import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { nameOf } from '#lib/paths.ts';
import { app } from '#lib/server/app.ts';
import { models } from '#lib/server/db/schema.ts';
import { attachment, streamFile } from '#lib/server/library/download.ts';
import { openFile } from '#lib/server/library/walk.ts';
import type { RequestHandler } from './$types';

const CONTENT_TYPES = { stl: 'model/stl', '3mf': 'model/3mf', step: 'model/step' };

export const GET: RequestHandler = async ({ params, request }) => {
	const { db, modelsDir } = app();
	const model = db
		.select()
		.from(models)
		.where(eq(models.id, Number(params.id)))
		.get();
	const file = model && (await openFile(modelsDir, model.path));
	if (!file) error(404);

	const { size } = await file.stat();
	const headers = {
		'Content-Type': CONTENT_TYPES[model.format],
		'Content-Length': String(size),
		'Content-Disposition': attachment(nameOf(model.path)),
		'Cache-Control': 'private, no-cache'
	};
	if (request.method === 'HEAD') {
		await file.close();
		return new Response(null, { headers });
	}
	return new Response(streamFile(file), { headers });
};
