import { fail, redirect } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import { createCollection, listCollections } from '#lib/server/library/collections.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => ({
	collections: listCollections(app().db, locals.user!.id, locals.locale)
});

export const actions: Actions = {
	create: async ({ request, locals }) => {
		const form = await request.formData();
		const values = {
			name: String(form.get('name') ?? ''),
			description: String(form.get('description') ?? '')
		};
		const created = createCollection(app().db, locals.user!.id, values);
		if (typeof created === 'string') return fail(400, { problem: created, values });
		redirect(303, `/collections/${created}`);
	}
};
