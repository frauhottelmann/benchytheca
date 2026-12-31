import { json } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import { pendingPreviews } from '#lib/server/library/previews.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () =>
	json(pendingPreviews(app().db), { headers: { 'Cache-Control': 'no-store' } });
