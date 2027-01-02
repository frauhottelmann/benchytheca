<script lang="ts">
	import { enhance } from '$app/forms';
	import CollectionForm from '#lib/CollectionForm.svelte';
	import Gallery from '#lib/Gallery.svelte';
	import { messages } from '#lib/i18n.ts';
	import Pager from '#lib/Pager.svelte';
	import { searchHref } from '#lib/search.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = $derived(messages[data.locale]);
	const collection = $derived(data.collection);
</script>

<svelte:head>
	<title>{collection.name} · Benchytheca</title>
</svelte:head>

<main>
	<div class="heading">
		<h1>{collection.name}</h1>
		{#if data.total}
			<a href={searchHref({ collection: collection.id })}>{t.searchCollection}</a>
		{/if}
	</div>
	{#if collection.description}<p class="description">{collection.description}</p>{/if}

	{#if data.total}
		<p>{t.entries(data.total)}</p>
		<Gallery locale={data.locale} label={t.collection} entries={data.entries} />
		<Pager
			locale={data.locale}
			page={data.page}
			pages={data.pages}
			href={(page) => `/collections/${collection.id}?page=${page}`}
		/>
	{:else if !data.gone}
		<p>{t.emptyCollection}</p>
	{/if}
	{#if data.gone}<p class="muted">{t.entriesGone(data.gone)}</p>{/if}

	{#if data.entries.length}
		{#key data.entries}
			<details>
				<summary>{t.removeEntries}</summary>
				<form method="POST" action="?/remove" {@attach enhance()}>
					{#each data.entries as { kind, id, title, folder } (`${kind} ${id}`)}
						<label>
							<input type="checkbox" name={kind} value={id} />
							<span>
								{title} <small>{folder === null ? t.object : folder || t.models}</small>
							</span>
						</label>
					{/each}
					<button>{t.removeFromCollection}</button>
				</form>
			</details>
		{/key}
	{/if}

	{#key JSON.stringify(collection)}
		<details open={form != null}>
			<summary>{t.edit}</summary>
			<CollectionForm
				locale={data.locale}
				action="?/save"
				submit={t.save}
				values={form?.values ?? collection}
				problem={form?.problem}
			/>
		</details>
	{/key}

	<details>
		<summary>{t.deleteCollection}</summary>
		<form method="POST" action="?/delete" {@attach enhance()}>
			<label>
				<input type="checkbox" name="confirmed" required />
				{t.deleteCollectionConfirm}
			</label>
			<button class="danger">{t.deleteCollection}</button>
		</form>
	</details>
</main>

<style>
	main {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
		max-width: 75rem;
		margin: 0 auto;
		padding: 1rem;
		overflow-wrap: anywhere;
	}

	h1,
	p {
		margin: 0;
	}

	a {
		color: var(--accent);
	}

	.heading {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.25rem 1rem;
	}

	.description {
		max-width: 45rem;
		white-space: pre-wrap;
	}

	small,
	.muted {
		color: var(--muted);
	}

	summary {
		padding: 0.5rem 0;
		cursor: pointer;
	}

	form {
		display: grid;
		justify-items: start;
		gap: 0.75rem;
		max-width: 40rem;
		padding: 0.5rem 0;
	}

	label {
		display: flex;
		align-items: start;
		gap: 0.75rem;
	}

	input[type='checkbox'] {
		flex: none;
		width: 1.5rem;
		min-height: 1.5rem;
		margin: 0;
		accent-color: var(--accent);
	}

	.danger {
		border-color: var(--danger);
		color: var(--danger);
	}
</style>
