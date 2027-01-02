import { error, fail, redirect } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import {
	addItems,
	createCollection,
	findCollection,
	listCollections
} from '#lib/server/library/collections.ts';
import { findEntries, modelsIn } from '#lib/server/library/organize.ts';
import type { Actions, PageServerLoad } from './$types';

/** The models that are selected in a folder, including those in selected folders */
const read = (form: FormData): number[] =>
	modelsIn(
		app(),
		findEntries(app(), {
			models: form.getAll('model').map(Number),
			folders: form.getAll('folder').map(Number)
		})
	).ids;

/** What was selected is sent along again, so that folders do not turn into long lists. */
const describe = (form: FormData) => ({
	count: read(form).length,
	models: form.getAll('model').map(String),
	folders: form.getAll('folder').map(String)
});

export const load: PageServerLoad = ({ locals }) => ({
	collections: listCollections(app().db, locals.user!.id, locals.locale)
});

export const actions: Actions = {
	choose: async ({ request }) => ({ chosen: describe(await request.formData()) }),
	add: async ({ request, locals }) => {
		const { db } = app();
		const userId = locals.user!.id;
		const form = await request.formData();
		const ids = read(form);
		if (!ids.length) error(400);
		let id: number;
		if (form.has('collection')) {
			({ id } = findCollection(db, userId, Number(form.get('collection'))) ?? error(404));
		} else {
			const name = String(form.get('name') ?? '');
			const created = createCollection(db, userId, { name, description: '' });
			if (typeof created === 'string') {
				return fail(400, { chosen: describe(form), problem: created, name });
			}
			id = created;
		}
		addItems(db, id, 'model', ids);
		redirect(303, `/collections/${id}`);
	}
};
