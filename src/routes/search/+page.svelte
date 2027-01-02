<script lang="ts">
	import Gallery from '#lib/Gallery.svelte';
	import { messages } from '#lib/i18n.ts';
	import Pager from '#lib/Pager.svelte';
	import { folderHref, withAncestors } from '#lib/paths.ts';
	import { defaultSort, FORMATS, searchHref, SORTS, type Sort } from '#lib/search.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = $derived(messages[data.locale]);
	const query = $derived(data.query);
	const title = $derived(query.text ? `${t.search}: ${query.text}` : t.allModels);
	/** The chosen folder, or the one the search was started from, and everything above it */
	const places = $derived(
		withAncestors(query.folder || query.from)
			.slice(1)
			.reverse()
	);
	const filtered = $derived(
		query.text !== '' ||
			query.folder !== '' ||
			query.tags.length > 0 ||
			query.format !== null ||
			query.collection !== null ||
			query.printed !== null
	);

	const valueOf = (sort: Sort) => (sort === defaultSort(query.text) ? '' : sort);

	let form: HTMLFormElement;
	const submit = () => form.requestSubmit();
</script>

<svelte:head>
	<title>{title} · Benchytheca</title>
</svelte:head>

<main>
	<h1>{title}</h1>

	<search>
		<form bind:this={form} action="/search" data-sveltekit-keepfocus data-sveltekit-noscroll>
			<div class="words">
				<input type="search" name="q" value={query.text} aria-label={t.searchTerm} />
				<button class="primary">{t.search}</button>
			</div>

			<div class="filters">
				{#if places.length}
					<label>
						{t.searchIn}
						<select name="in" value={query.folder} onchange={submit}>
							<option value="">{t.everywhere}</option>
							{#each places as place (place)}
								<option value={place}>{t.withSubfolders(place)}</option>
							{/each}
						</select>
					</label>
					<input type="hidden" name="from" value={places[0]} />
				{/if}
				<label>
					{t.format}
					<select name="format" value={query.format ?? ''} onchange={submit}>
						<option value="">{t.allFormats}</option>
						{#each FORMATS as format (format)}
							<option value={format}>{format.toUpperCase()}</option>
						{/each}
					</select>
				</label>
				{#if data.collections.length}
					<label>
						{t.collection}
						<select name="collection" value={String(query.collection ?? '')} onchange={submit}>
							<option value="">{t.allCollections}</option>
							{#each data.collections as { id, name } (id)}
								<option value={String(id)}>{name}</option>
							{/each}
						</select>
					</label>
				{/if}
				<label>
					{t.printed}
					<select name="printed" value={query.printed ?? ''} onchange={submit}>
						<option value="">{t.allPrinted}</option>
						<option value="yes">{t.printed}</option>
						<option value="no">{t.notPrinted}</option>
					</select>
				</label>
				<label>
					{t.sortBy}
					<select name="sort" value={valueOf(query.sort)} onchange={submit}>
						{#each SORTS.filter((sort) => query.text || sort !== 'relevance') as sort (sort)}
							<option value={valueOf(sort)}>{t.sorts[sort]}</option>
						{/each}
					</select>
				</label>
			</div>

			{#if data.tags.length}
				<fieldset>
					<legend>{t.tags}</legend>
					<div class="tags">
						{#each data.tags as tag (tag.name)}
							<label>
								<input
									type="checkbox"
									name="tag"
									value={tag.name}
									checked={tag.chosen}
									onchange={submit}
								/>
								{tag.name} <span class="count">{tag.count}</span>
							</label>
						{/each}
					</div>
				</fieldset>
			{/if}
			<noscript><button>{t.apply}</button></noscript>
		</form>
	</search>

	{#if data.folders.length}
		<ul class="folders" aria-label={t.folders}>
			{#each data.folders as path (path)}
				<li><a href={folderHref(path)}><span aria-hidden="true">📁</span> {path}</a></li>
			{/each}
		</ul>
	{/if}

	<p class="summary">
		<span role="status">{data.total ? t.found(data.total) : t.nothingFound}</span>
		{#if filtered}<a href="/search">{t.resetFilters}</a>{/if}
	</p>

	{#if data.entries.length}
		<Gallery locale={data.locale} entries={data.entries} />
	{/if}

	<Pager
		locale={data.locale}
		page={data.page}
		pages={data.pages}
		href={(page) => searchHref({ ...query, page })}
	/>
</main>

<style>
	main,
	form {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
	}

	main {
		max-width: 90rem;
		margin: 0 auto;
		padding: 1rem;
	}

	h1,
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}

	a {
		color: var(--accent);
	}

	.words {
		display: flex;
		gap: 0.5rem;
		max-width: 40rem;
	}

	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
	}

	.filters label {
		display: grid;
		max-width: 100%;
		color: var(--muted);
		font-size: 0.875rem;
	}

	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		padding: 0;
		color: var(--muted);
		font-size: 0.875rem;
	}

	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		max-height: 11rem;
		overflow-y: auto;
		/* Room for the focus outline */
		padding: 0.25rem;
	}

	.tags label {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		min-height: 2rem;
		padding: 0 0.75rem;
		border: 1px solid var(--border);
		border-radius: 1rem;
		background: var(--surface);
		cursor: pointer;
	}

	.tags input {
		width: auto;
		min-height: 0;
		margin: 0;
		accent-color: var(--accent);
	}

	.count {
		color: var(--muted);
		font-size: 0.875rem;
	}

	.folders {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
		overflow-wrap: anywhere;
	}

	.summary {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1rem;
	}
</style>
