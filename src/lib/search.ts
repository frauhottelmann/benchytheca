import type { ModelFormat } from './formats.ts';

export const FORMATS: ModelFormat[] = ['stl', '3mf', 'step'];
export const SORTS = ['relevance', 'newest', 'name', 'size'] as const;
export type Sort = (typeof SORTS)[number];

export interface SearchQuery {
	text: string;
	/** Folder to search in, including its subfolders. '' stands for everywhere. */
	folder: string;
	/** Folder the search was started from, offered as a place to search in */
	from: string;
	/** Models must have all of these */
	tags: string[];
	format: ModelFormat | null;
	/** One of the user's own collections */
	collection: number | null;
	/** Whether the user has printed the model */
	printed: 'yes' | 'no' | null;
	sort: Sort;
	page: number;
}

/** Left out of the address, so that it changes when words are added to a list of all models */
export const defaultSort = (text: string): Sort => (text ? 'relevance' : 'newest');

export function parsePage(params: URLSearchParams): number {
	const page = Number(params.get('page'));
	return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

/** The query is kept in the address, so results can be bookmarked and work without JavaScript. */
export function parseSearch(params: URLSearchParams): SearchQuery {
	const text = (params.get('q') ?? '').trim().slice(0, 200);
	const sort = params.get('sort');
	// Without words, there is nothing a model could be relevant for
	const usable = SORTS.filter((name) => text || name !== 'relevance');
	return {
		text,
		folder: params.get('in') ?? '',
		from: params.get('from') ?? '',
		tags: [...new Set(params.getAll('tag').filter(Boolean))].slice(0, 20),
		format: FORMATS.find((name) => name === params.get('format')) ?? null,
		collection: Number(params.get('collection')) || null,
		printed: (['yes', 'no'] as const).find((name) => name === params.get('printed')) ?? null,
		sort: usable.find((name) => name === sort) ?? defaultSort(text),
		page: parsePage(params)
	};
}

export function searchHref(query: Partial<SearchQuery>): string {
	const params = new URLSearchParams();
	if (query.text) params.set('q', query.text);
	if (query.folder) params.set('in', query.folder);
	if (query.from) params.set('from', query.from);
	for (const tag of query.tags ?? []) params.append('tag', tag);
	if (query.format) params.set('format', query.format);
	if (query.collection) params.set('collection', String(query.collection));
	if (query.printed) params.set('printed', query.printed);
	if (query.sort && query.sort !== defaultSort(query.text ?? '')) params.set('sort', query.sort);
	if (query.page && query.page > 1) params.set('page', String(query.page));
	return params.size ? `/search?${params}` : '/search';
}
