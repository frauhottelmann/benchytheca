import { fail, redirect } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import { changeEach, type Failure } from '#lib/server/library/organize.ts';
import { KEEP_DAYS, listTrash, purge, restore } from '#lib/server/library/trash.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	entries: listTrash(app().db).map(({ deletedAt, ...entry }) => ({
		...entry,
		secondsAgo: Math.max(0, Math.round((Date.now() - deletedAt.getTime()) / 1000))
	})),
	keepDays: KEEP_DAYS,
	writable: app().scanner.status().writable
});

const read = (form: FormData) => form.getAll('id').map(Number);

function finish(failures: (Failure & { item: number })[]) {
	if (!failures.length) redirect(303, '/trash');
	return fail(400, {
		failures: failures.map(({ item, code, suggestion }) => ({ id: item, code, suggestion }))
	});
}

export const actions: Actions = {
	restore: async ({ request }) => {
		const form = await request.formData();
		const freeName = form.has('freeName');
		return finish(await changeEach(app(), read(form), (id) => restore(app(), id, { freeName })));
	},
	purge: async ({ request }) => {
		const form = await request.formData();
		if (!form.has('confirmed')) redirect(303, '/trash');
		return finish(await changeEach(app(), read(form), (id) => purge(app(), id)));
	}
};
