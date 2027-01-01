<script lang="ts">
	import { formatSize } from '#lib/format.ts';
	import { messages } from '#lib/i18n.ts';
	import Pager from '#lib/Pager.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = $derived(messages[data.locale]);
</script>

<svelte:head>
	<title>{t.duplicates} · Benchytheca</title>
</svelte:head>

<main>
	<h1>{t.duplicates}</h1>
	{#if data.total}
		<p>{t.duplicatesHint(formatSize(data.extra, data.locale))}</p>
		<ul aria-label={t.duplicates}>
			{#each data.entries as group (group.checksum)}
				<li>
					<div class="picture">
						{#if group.preview}<img src={group.preview} alt="" loading="lazy" />{/if}
					</div>
					<div class="text">
						<span>{group.places.length} × {formatSize(group.size, data.locale)}</span>
						{#each group.places as place (place.id)}
							<div>
								<a href="/models/{place.id}">{place.path}</a>
								{#if place.described}<small>{t.described}</small>{/if}
							</div>
						{/each}
					</div>
				</li>
			{/each}
		</ul>
		<Pager
			locale={data.locale}
			page={data.page}
			pages={data.pages}
			href={(page) => `/duplicates?page=${page}`}
		/>
	{:else}
		<p>{t.noDuplicates}</p>
	{/if}
</main>

<style>
	main {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
		max-width: 60rem;
		margin: 0 auto;
		padding: 1rem;
	}

	h1,
	p {
		margin: 0;
	}

	a {
		display: inline-block;
		padding: 0.125rem 0;
		color: var(--accent);
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		align-items: start;
		gap: 0.75rem;
		padding: 0.75rem 0;
		border-bottom: 1px solid var(--border);
	}

	.picture {
		flex: none;
		width: 4rem;
		height: 4rem;
	}

	img {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}

	.text {
		display: grid;
		gap: 0.25rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	small {
		display: block;
		color: var(--muted);
	}
</style>
