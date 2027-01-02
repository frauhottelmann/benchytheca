import { fail, redirect } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import { listDuplicates } from '#lib/server/library/cleanup.ts';
import { changeEach, findEntries } from '#lib/server/library/organize.ts';
import { trashCopy } from '#lib/server/library/trash.ts';
import { parsePage } from '#lib/search.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => ({
	...listDuplicates(app().db, parsePage(url.searchParams)),
	writable: app().scanner.status().writable
});

export const actions: Actions = {
	delete: async ({ request, locals }) => {
		const ids = (await request.formData()).getAll('model').map(Number);
		const entries = findEntries(app(), { models: ids, folders: [] });
		const failures = await changeEach(app(), entries, (entry) =>
			trashCopy(app(), entry, locals.user!.id)
		);
		if (!failures.length) redirect(303, '/duplicates');
		return fail(400, {
			failures: failures.map(({ item, code }) => ({ path: item.path, code }))
		});
	}
};
