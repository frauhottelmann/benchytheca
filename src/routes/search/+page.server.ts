import { app } from '#lib/server/app.ts';
import { allTags, tagKey } from '#lib/server/library/metadata.ts';
import { search } from '#lib/server/library/search.ts';
import { parseSearch } from '#lib/search.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals }) => {
	const { db } = app();
	const query = parseSearch(url.searchParams);
	const chosen = new Set(query.tags.map(tagKey));
	const known = allTags(db).map((tag) => ({ ...tag, chosen: chosen.delete(tagKey(tag.name)) }));
	// Tags in the address that no longer exist still apply, so they must be possible to turn off
	const unknown = query.tags
		.filter((name) => chosen.has(tagKey(name)))
		.map((name) => ({ name, count: 0, chosen: true }));
	return {
		query,
		tags: [...unknown, ...known],
		...search(db, query, locals.locale, locals.user!.id)
	};
};
