<script lang="ts">
	import Breadcrumbs from '#lib/Breadcrumbs.svelte';
	import { formatDimensions, formatSize } from '#lib/format.ts';
	import { messages } from '#lib/i18n.ts';
	import ModelViewer from '#lib/ModelViewer.svelte';
	import { folderHref, parentOf } from '#lib/paths.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = $derived(messages[data.locale]);
	const model = $derived(data.model);
</script>

<svelte:head>
	<title>{model.name} · Benchytheca</title>
</svelte:head>

<main>
	{#if model.folderExists}
		<Breadcrumbs locale={data.locale} folder={model.folder} />
	{/if}

	<div class="heading">
		<h1>{model.name}</h1>
		{#if !model.missing}
			<a href="/models/{model.id}/file" download>{t.download}</a>
		{/if}
	</div>

	{#if model.missing}
		<p class="problem">{t.missingModel(model.folder || t.models)}</p>
	{:else}
		{#key `${model.id} ${model.checksum}`}
			<ModelViewer locale={data.locale} {model} />
		{/key}
	{/if}

	<dl>
		<div>
			<dt>{t.dimensions}</dt>
			<dd>
				{model.dimensions ? formatDimensions(model.dimensions, data.locale) : t.unknownYet}
			</dd>
		</div>
		<div>
			<dt>{t.format}</dt>
			<dd>{model.format.toUpperCase()}</dd>
		</div>
		<div>
			<dt>{t.size}</dt>
			<dd>{formatSize(model.size, data.locale)}</dd>
		</div>
		{#if model.copies.length}
			<div>
				<dt>{t.alsoIn.replace(':', '')}</dt>
				{#each model.copies as copy (copy)}
					<dd><a href={folderHref(parentOf(copy))}>{copy}</a></dd>
				{/each}
			</div>
		{/if}
	</dl>
</main>

<style>
	main {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
		max-width: 75rem;
		margin: 0 auto;
		padding: 1rem;
	}

	h1,
	p,
	dl,
	dd {
		margin: 0;
		overflow-wrap: anywhere;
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

	dl {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem 2.5rem;
	}

	dt {
		color: var(--muted);
	}

	.problem {
		color: var(--danger);
	}
</style>
