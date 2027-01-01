import { app } from '#lib/server/app.ts';
import { listDuplicates } from '#lib/server/library/cleanup.ts';
import { parsePage } from '#lib/search.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) =>
	listDuplicates(app().db, parsePage(url.searchParams));
