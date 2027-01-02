<script lang="ts">
	import CollectionForm from '#lib/CollectionForm.svelte';
	import { messages } from '#lib/i18n.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = $derived(messages[data.locale]);
</script>

<svelte:head>
	<title>{t.collections} · Benchytheca</title>
</svelte:head>

<main>
	<h1>{t.collections}</h1>
	<p class="muted">{t.collectionsHint}</p>

	{#if data.collections.length}
		<ul aria-label={t.collections}>
			{#each data.collections as { id, name, description, count } (id)}
				<li>
					<a href="/collections/{id}">{name}</a>
					<span class="muted">{t.entries(count)}</span>
					{#if description}<p>{description}</p>{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p>{t.noCollections}</p>
	{/if}

	<section>
		<h2>{t.newCollection}</h2>
		<CollectionForm
			locale={data.locale}
			action="?/create"
			submit={t.create}
			values={form?.values}
			problem={form?.problem}
		/>
	</section>
</main>

<style>
	main {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
		max-width: 45rem;
		margin: 0 auto;
		padding: 1rem;
		overflow-wrap: anywhere;
	}

	h1,
	h2,
	p {
		margin: 0;
	}

	h2 {
		font-size: 1.25rem;
	}

	ul {
		display: grid;
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.25rem 1rem;
		padding: 0.75rem;
		border: 1px solid var(--border);
		border-radius: 0.375rem;
		background: var(--surface);
	}

	li p {
		width: 100%;
		white-space: pre-wrap;
	}

	a {
		color: var(--accent);
		font-weight: 600;
	}

	.muted {
		color: var(--muted);
	}
</style>
