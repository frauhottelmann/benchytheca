import { error } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import { viewFolder, type FolderView } from '#lib/server/library/browse.ts';
import type { PageServerLoad } from './$types';

const EMPTY: FolderView = { tree: [], subfolders: [], models: [] };

export const load: PageServerLoad = ({ params, locals }) => {
	const { db, scanner } = app();
	// The model folder itself is only known after the first scan
	const view = viewFolder(db, params.path, locals.locale) ?? (params.path ? undefined : EMPTY);
	if (!view) error(404);

	const { running, progress, last } = scanner.status();
	return {
		path: params.path,
		...view,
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
