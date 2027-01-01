import { redirect } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import { forgetMissing, listMissing } from '#lib/server/library/cleanup.ts';
import { parsePage } from '#lib/search.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const { entries, ...paged } = listMissing(app().db, parsePage(url.searchParams));
	return {
		...paged,
		entries: entries.map(({ missingSince, ...entry }) => ({
			...entry,
			secondsAgo: Math.round((Date.now() - missingSince.getTime()) / 1000)
		}))
	};
};

export const actions: Actions = {
	forget: async ({ request }) => {
		const form = await request.formData();
		forgetMissing(app().db, form.getAll('id').map(Number));
		redirect(303, '/missing');
	}
};
