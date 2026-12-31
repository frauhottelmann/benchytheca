import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { nameOf, parentOf } from '#lib/paths.ts';
import { app } from '#lib/server/app.ts';
import { contents, models } from '#lib/server/db/schema.ts';
import { findCopies } from '#lib/server/library/browse.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const { db } = app();
	const row = db
		.select()
		.from(models)
		.leftJoin(contents, eq(contents.checksum, models.checksum))
		.where(eq(models.id, Number(params.id)))
		.get();
	if (!row) error(404);

	const { id, path, format, size, checksum, missingSince, folderId } = row.models;
	const { width, depth, height, preview } = row.contents ?? {};
	return {
		model: {
			id,
			name: nameOf(path),
			folder: parentOf(path),
			/** The folder of a missing file may be gone as well */
			folderExists: folderId !== null,
			format,
			size,
			checksum,
			missing: missingSince !== null,
			copies: missingSince ? [] : findCopies(db, checksum, path),
			dimensions: width != null && depth != null && height != null ? [width, depth, height] : null,
			preview: preview != null
		}
	};
};
