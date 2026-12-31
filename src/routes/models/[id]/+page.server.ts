import { error, fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { nameOf, parentOf } from '#lib/paths.ts';
import { app } from '#lib/server/app.ts';
import { contents, models } from '#lib/server/db/schema.ts';
import { findCopies } from '#lib/server/library/browse.ts';
import { allTags, saveMetadata, tagsOf } from '#lib/server/library/metadata.ts';
import type { Actions, PageServerLoad } from './$types';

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
	const { title, notes, source, license } = row.models;
	const { width, depth, height, preview } = row.contents ?? {};
	return {
		model: {
			id,
			name: nameOf(path),
			title,
			notes,
			source,
			license,
			tags: tagsOf(db, [id]).get(id)!,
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
		},
		knownTags: allTags(db).map(({ name }) => name)
	};
};

export const actions: Actions = {
	save: async ({ params, request }) => {
		const { db } = app();
		const id = Number(params.id);
		if (!db.select().from(models).where(eq(models.id, id)).get()) error(404);

		const form = await request.formData();
		const read = (name: string) => String(form.get(name) ?? '');
		const values = {
			title: read('title'),
			notes: read('notes'),
			source: read('source'),
			license: read('license'),
			tags: read('tags')
		};
		const problem = saveMetadata(db, id, values);
		if (problem) return fail(400, { problem, values });
		redirect(303, `/models/${id}`);
	}
};
