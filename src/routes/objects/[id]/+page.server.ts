import { error, fail, redirect } from '@sveltejs/kit';
import { count, eq } from 'drizzle-orm';
import { app } from '#lib/server/app.ts';
import { models, objects } from '#lib/server/db/schema.ts';
import { collectionsOf, setCollections } from '#lib/server/library/collections.ts';
import { allTags } from '#lib/server/library/metadata.ts';
import { objectNotesOf, saveObjectNotes } from '#lib/server/library/notes.ts';
import {
	dissolveObject,
	objectTagsOf,
	removeFromObject,
	saveObject,
	setCover
} from '#lib/server/library/objects.ts';
import { filesOf } from '#lib/server/library/search.ts';
import type { Actions, PageServerLoad } from './$types';

function find(id: string) {
	const { db } = app();
	const object = db
		.select()
		.from(objects)
		.where(eq(objects.id, Number(id)))
		.get();
	return object ?? error(404);
}

export const load: PageServerLoad = ({ params, locals }) => {
	const { db } = app();
	const object = find(params.id);
	const files = filesOf(db, object.id, locals.locale, locals.user!.id);
	const { all } = db
		.select({ all: count() })
		.from(models)
		.where(eq(models.objectId, object.id))
		.get()!;
	return {
		object: {
			...object,
			tags: objectTagsOf(db, [object.id]).get(object.id)!,
			notes: objectNotesOf(db, locals.user!.id, object.id)
		},
		files,
		/** Files that are missing or in the trash */
		gone: all - files.length,
		collections: collectionsOf(db, locals.user!.id, 'object', object.id, locals.locale),
		knownTags: allTags(db).map(({ name }) => name)
	};
};

export const actions: Actions = {
	setCollections: async ({ params, request, locals }) => {
		const { db } = app();
		const { id } = find(params.id);
		const form = await request.formData();
		const values = {
			chosen: form.getAll('collection').map(Number),
			newName: String(form.get('newCollection') ?? '')
		};
		const problem = setCollections(db, locals.user!.id, 'object', id, values);
		if (problem) return fail(400, { rejectedCollections: { problem, ...values } });
		redirect(303, `/objects/${id}`);
	},
	saveNotes: async ({ params, request, locals }) => {
		const { id } = find(params.id);
		const notes = String((await request.formData()).get('notes') ?? '');
		if (!saveObjectNotes(app().db, locals.user!.id, id, notes)) {
			return fail(400, { rejectedNotes: notes });
		}
		redirect(303, `/objects/${id}`);
	},
	save: async ({ params, request }) => {
		const { id } = find(params.id);
		const form = await request.formData();
		const read = (name: string) => String(form.get(name) ?? '');
		const values = {
			title: read('title'),
			source: read('source'),
			license: read('license'),
			tags: read('tags')
		};
		const problem = saveObject(app().db, id, values);
		if (problem) return fail(400, { rejected: { problem, values } });
		redirect(303, `/objects/${id}`);
	},
	setCover: async ({ params, request }) => {
		const { id } = find(params.id);
		setCover(app().db, id, Number((await request.formData()).get('cover')) || null);
		redirect(303, `/objects/${id}`);
	},
	remove: async ({ params, request }) => {
		const { db } = app();
		const { id } = find(params.id);
		removeFromObject(db, id, (await request.formData()).getAll('model').map(Number));
		// Without files, the object is gone as well
		const remains = db.select().from(objects).where(eq(objects.id, id)).get();
		redirect(303, remains ? `/objects/${id}` : '/search');
	},
	dissolve: async ({ params, request }) => {
		const { id } = find(params.id);
		if (!(await request.formData()).has('confirmed')) redirect(303, `/objects/${id}`);
		dissolveObject(app().db, id);
		redirect(303, '/search');
	}
};
