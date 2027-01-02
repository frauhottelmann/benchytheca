import { error } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import { sendModel } from '#lib/server/library/download.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, request }) =>
	(await sendModel(app(), Number(params.id), request)) ?? error(404);
