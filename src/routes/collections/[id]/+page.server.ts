import { error, fail, redirect } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import {
	deleteCollection,
	entriesOf,
	findCollection,
	removeItems,
	saveCollection
} from '#lib/server/library/collections.ts';
import { parsePage } from '#lib/search.ts';
import type { Actions, PageServerLoad } from './$types';

/** Those of others are treated as if they did not exist */
const find = (id: string, locals: App.Locals) =>
	findCollection(app().db, locals.user!.id, Number(id)) ?? error(404);

export const load: PageServerLoad = ({ params, locals, url }) => {
	const collection = find(params.id, locals);
	const { id, name, description } = collection;
	return {
		collection: { id, name, description },
		...entriesOf(app().db, collection, locals.locale, parsePage(url.searchParams))
	};
};

export const actions: Actions = {
	save: async ({ params, request, locals }) => {
		const collection = find(params.id, locals);
		const form = await request.formData();
		const values = {
			name: String(form.get('name') ?? ''),
			description: String(form.get('description') ?? '')
		};
		const problem = saveCollection(app().db, collection, values);
		if (problem) return fail(400, { problem, values });
		redirect(303, `/collections/${collection.id}`);
	},
	remove: async ({ params, request, locals }) => {
		const { id } = find(params.id, locals);
		const form = await request.formData();
		for (const kind of ['model', 'object'] as const) {
			removeItems(app().db, id, kind, form.getAll(kind).map(Number));
		}
		redirect(303, `/collections/${id}`);
	},
	delete: async ({ params, request, locals }) => {
		const { id } = find(params.id, locals);
		if (!(await request.formData()).has('confirmed')) redirect(303, `/collections/${id}`);
		deleteCollection(app().db, id);
		redirect(303, '/collections');
	}
};
