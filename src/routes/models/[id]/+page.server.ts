import { error, fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { nameOf, parentOf } from '#lib/paths.ts';
import { app } from '#lib/server/app.ts';
import { contents, models, objects } from '#lib/server/db/schema.ts';
import { findCopies } from '#lib/server/library/browse.ts';
import { collectionsOf, setCollections } from '#lib/server/library/collections.ts';
import { allTags, saveMetadata, tagsOf } from '#lib/server/library/metadata.ts';
import { notesOf, saveNotes } from '#lib/server/library/notes.ts';
import { printOf, removePrint, savePrint } from '#lib/server/library/prints.ts';
import { originalPath } from '#lib/server/library/trash.ts';
import { orcaSlicerLink } from '#lib/server/slicer-links.ts';
import type { Actions, PageServerLoad } from './$types';

/** In the time zone of the server, see the variable TZ */
const today = () => new Date().toLocaleDateString('sv');

export const load: PageServerLoad = ({ params, locals }) => {
	const { db } = app();
	const row = db
		.select()
		.from(models)
		.leftJoin(contents, eq(contents.checksum, models.checksum))
		.leftJoin(objects, eq(objects.id, models.objectId))
		.where(eq(models.id, Number(params.id)))
		.get();
	if (!row) error(404);

	const { id, format, size, checksum, missingSince, folderId } = row.models;
	const path = originalPath(db, row.models);
	const trashed = row.models.trashId !== null;
	const { title, source, license } = row.models;
	const { width, depth, height, preview } = row.contents ?? {};
	return {
		model: {
			id,
			name: nameOf(path),
			title,
			notes: notesOf(db, locals.user!.id, id),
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
			trashed,
			copies: missingSince ? [] : findCopies(db, checksum, path),
			dimensions: width != null && depth != null && height != null ? [width, depth, height] : null,
			preview: preview != null,
			object: row.objects && { id: row.objects.id, title: row.objects.title }
		},
		print: printOf(db, locals.user!.id, id),
		today: today(),
		collections: collectionsOf(db, locals.user!.id, 'model', id, locals.locale),
		knownTags: allTags(db).map(({ name }) => name)
	};
};

export const actions: Actions = {
	openInSlicer: ({ params, url }) => {
		const { db, slicerLinks } = app();
		const model = db
			.select()
			.from(models)
			.where(eq(models.id, Number(params.id)))
			.get();
		if (!model || model.missingSince) error(404);
		return {
			slicerLink: orcaSlicerLink(url.origin, slicerLinks.create(model.id), nameOf(model.path))
		};
	},
	setCollections: async ({ params, request, locals }) => {
		const { db } = app();
		const id = Number(params.id);
		if (!db.select().from(models).where(eq(models.id, id)).get()) error(404);
		const form = await request.formData();
		const values = {
			chosen: form.getAll('collection').map(Number),
			newName: String(form.get('newCollection') ?? '')
		};
		const problem = setCollections(db, locals.user!.id, 'model', id, values);
		if (problem) return fail(400, { rejectedCollections: { problem, ...values } });
		redirect(303, `/models/${id}`);
	},
	savePrinted: async ({ params, request, locals }) => {
		const { db } = app();
		const id = Number(params.id);
		if (!db.select().from(models).where(eq(models.id, id)).get()) error(404);
		const form = await request.formData();
		if (!form.has('printed')) removePrint(db, locals.user!.id, id);
		// Date fields send nothing else
		else if (!savePrint(db, locals.user!.id, id, String(form.get('date') ?? ''))) error(400);
		redirect(303, `/models/${id}`);
	},
	saveNotes: async ({ params, request, locals }) => {
		const { db } = app();
		const id = Number(params.id);
		if (!db.select().from(models).where(eq(models.id, id)).get()) error(404);
		const notes = String((await request.formData()).get('notes') ?? '');
		if (!saveNotes(db, locals.user!.id, id, notes)) return fail(400, { rejectedNotes: notes });
		redirect(303, `/models/${id}`);
	},
	save: async ({ params, request }) => {
		const { db } = app();
		const id = Number(params.id);
		if (!db.select().from(models).where(eq(models.id, id)).get()) error(404);

		const form = await request.formData();
		const read = (name: string) => String(form.get(name) ?? '');
		const values = {
			title: read('title'),
			source: read('source'),
			license: read('license'),
			tags: read('tags')
		};
		const problem = saveMetadata(db, id, values);
		if (problem) return fail(400, { rejected: { problem, values } });
		redirect(303, `/models/${id}`);
	}
};
