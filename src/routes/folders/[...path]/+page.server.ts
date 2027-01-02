import { error, fail, redirect } from '@sveltejs/kit';
import { folderHref } from '#lib/paths.ts';
import { app } from '#lib/server/app.ts';
import { AddError, createFolder } from '#lib/server/library/add.ts';
import { viewFolder, type FolderView } from '#lib/server/library/browse.ts';
import { countIssues } from '#lib/server/library/cleanup.ts';
import { pendingPreviews } from '#lib/server/library/previews.ts';
import type { Actions, PageServerLoad } from './$types';

const EMPTY: FolderView = { id: 0, tree: [], subfolders: [], models: [] };

export const load: PageServerLoad = ({ params, locals }) => {
	const { db, scanner } = app();
	// The model folder itself is only known after the first scan
	const view = viewFolder(db, params.path, locals.locale) ?? (params.path ? undefined : EMPTY);
	if (!view) error(404);

	const { running, progress, last, writable } = scanner.status();
	return {
		path: params.path,
		...view,
		writable,
		issues: countIssues(db),
		previewsMissing: pendingPreviews(db).length,
		scan: {
			running,
			progress,
			last: last && {
				secondsAgo: Math.max(0, Math.round((Date.now() - last.finishedAt.getTime()) / 1000)),
				error: last.error,
				unreadable: last.unreadable,
				unsettled: last.unsettled
			}
		}
	};
};

export const actions: Actions = {
	createFolder: async ({ params, request }) => {
		const name = String((await request.formData()).get('name') ?? '');
		let path;
		try {
			path = await createFolder(app(), params.path, name);
		} catch (error) {
			if (!(error instanceof AddError)) throw error;
			if (error.cause) console.warn('Folder not created:', error.cause);
			return fail(400, { error: error.code, name: error.details.suggestion ?? name });
		}
		redirect(303, folderHref(path));
	}
};
