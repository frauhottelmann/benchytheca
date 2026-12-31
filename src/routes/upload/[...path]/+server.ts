import { json } from '@sveltejs/kit';
import type { AddErrorCode } from '#lib/i18n.ts';
import { app } from '#lib/server/app.ts';
import { AddError, checkUpload, storeUpload } from '#lib/server/library/add.ts';
import { takeEmbeddedPreviews } from '#lib/server/library/previews.ts';
import type { RequestHandler } from './$types';

const STATUS: Partial<Record<AddErrorCode, number>> = {
	exists: 409,
	duplicate: 409,
	tooLarge: 413,
	format: 415,
	notWritable: 403,
	folderGone: 404,
	unavailable: 503,
	noSpace: 507
};

function refuse(error: unknown): Response {
	if (!(error instanceof AddError)) throw error;
	if (error.cause) console.warn('Upload refused:', error.cause);
	return json({ error: error.code, ...error.details }, { status: STATUS[error.code] ?? 400 });
}

/** Tells whether a file of ?size= bytes could be stored here, before the browser sends it all. */
export const GET: RequestHandler = async ({ params, url }) => {
	try {
		await checkUpload(app(), params.path, Number(url.searchParams.get('size')));
		return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
	} catch (error) {
		return refuse(error);
	}
};

/** Takes the plain file as the body. An existing file is never replaced. */
export const PUT: RequestHandler = async ({ params, request, url }) => {
	const size = Number(url.searchParams.get('size'));
	try {
		const body = request.body ?? new Blob().stream();
		const keepCopy = url.searchParams.has('copy');
		const path = await storeUpload(app(), params.path, body, { size, keepCopy });
		await takeEmbeddedPreviews(app(), { path });
		return json({ path }, { status: 201 });
	} catch (error) {
		return refuse(error);
	}
};
