import { error, fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { folderHref, nameOf, parentOf } from '#lib/paths.ts';
import { app } from '#lib/server/app.ts';
import { folders, objects } from '#lib/server/db/schema.ts';
import {
	changeEach,
	countOthers,
	findEntries,
	moveEntry,
	renameEntry,
	splitName,
	type Entry,
	modelsIn,
	type Failure
} from '#lib/server/library/organize.ts';
import { createObject, addToObject, listObjects } from '#lib/server/library/objects.ts';
import { KEEP_DAYS, trashEntry } from '#lib/server/library/trash.ts';
import type { Actions, PageServerLoad } from './$types';

/** Selected models and folders, from the address or from a form */
const read = (source: URLSearchParams | FormData): Entry[] =>
	findEntries(app(), {
		models: source.getAll('model').map(Number),
		folders: source.getAll('folder').map(Number)
	});

async function describe(entries: Entry[]) {
	let others = 0;
	for (const { kind, path } of entries) {
		if (kind === 'folder') others += await countOthers(app(), path);
	}
	return {
		entries: entries.map((entry) => ({ ...entry, ...splitName(entry.kind, nameOf(entry.path)) })),
		others,
		models: modelsIn(app(), entries)
	};
}

export const load: PageServerLoad = async ({ url, locals }) => {
	const collator = new Intl.Collator(locals.locale, { numeric: true });
	return {
		linked: await describe(read(url.searchParams)),
		folders: app()
			.db.select({ id: folders.id, path: folders.path })
			.from(folders)
			.all()
			.sort((a, b) => collator.compare(a.path, b.path)),
		objects: listObjects(app().db, locals.locale),
		writable: app().scanner.status().writable,
		keepDays: KEEP_DAYS
	};
};

/** Only what has failed stays selected, next to the reasons. */
async function report(
	failures: (Failure & { item: Entry })[],
	input: { name?: string; target?: number } = {}
) {
	return fail(400, {
		chosen: await describe(read(idsOf(failures.map(({ item }) => item)))),
		failures: failures.map(({ item, code, suggestion }) => ({ path: item.path, code, suggestion })),
		...input
	});
}

const idsOf = (entries: Entry[]) =>
	new URLSearchParams(
		entries.map(({ kind, id }) => [kind === 'file' ? 'model' : 'folder', String(id)])
	);

/** Back to the model, or to the folder that the entries were in */
function leave(entries: Entry[], deleted = false): never {
	const [first] = entries;
	if (!first) redirect(303, '/folders');
	if (!deleted && entries.length === 1 && first.kind === 'file') {
		redirect(303, `/models/${first.id}`);
	}
	redirect(303, folderHref(parentOf(first.path)));
}

export const actions: Actions = {
	choose: async ({ request }) => ({ chosen: await describe(read(await request.formData())) }),
	group: async ({ request }) => {
		const { db } = app();
		const form = await request.formData();
		const entries = read(form);
		const { ids } = modelsIn(app(), entries);
		if (!ids.length) error(400);
		if (form.has('object')) {
			const id = Number(form.get('object'));
			if (!db.select().from(objects).where(eq(objects.id, id)).get()) error(404);
			addToObject(db, id, ids);
			redirect(303, `/objects/${id}`);
		}
		const title = String(form.get('title') ?? '');
		const created = createObject(db, title, ids);
		if (typeof created === 'number') redirect(303, `/objects/${created}`);
		return fail(400, { chosen: await describe(entries), groupProblem: created, title });
	},
	rename: async ({ request }) => {
		const form = await request.formData();
		const entries = read(form);
		if (entries.length !== 1) error(400);
		const name = String(form.get('name') ?? '');
		const failures = await changeEach(app(), entries, (entry) => renameEntry(app(), entry, name));
		if (failures.length) {
			const [{ item, suggestion }] = failures;
			return report(failures, {
				name: suggestion ? splitName(item.kind, suggestion).base : name
			});
		}
		leave(entries);
	},
	move: async ({ request }) => {
		const form = await request.formData();
		const entries = read(form);
		const target = app()
			.db.select()
			.from(folders)
			.all()
			.find(({ id }) => id === Number(form.get('target')));
		if (!target) error(400);
		const freeName = form.has('freeName');
		const failures = await changeEach(app(), entries, (entry) =>
			moveEntry(app(), entry, target.path, { freeName })
		);
		if (failures.length) return report(failures, { target: target.id });
		leave(entries);
	},
	delete: async ({ request, locals }) => {
		const entries = read(await request.formData());
		const failures = await changeEach(app(), entries, (entry) =>
			trashEntry(app(), entry, locals.user!.id)
		);
		if (failures.length) return report(failures);
		leave(entries, true);
	}
};
