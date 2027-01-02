<script lang="ts">
	import { enhance } from '$app/forms';
	import Breadcrumbs from '#lib/Breadcrumbs.svelte';
	import { formatDimensions, formatSize } from '#lib/format.ts';
	import { messages } from '#lib/i18n.ts';
	import MetadataForm from '#lib/MetadataForm.svelte';
	import ModelViewer from '#lib/ModelViewer.svelte';
	import { folderHref, parentOf } from '#lib/paths.ts';
	import { atLeast } from '#lib/roles.ts';
	import { searchHref } from '#lib/search.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = $derived(messages[data.locale]);
	const model = $derived(data.model);
	const mayEdit = $derived(atLeast(data.user!.role, 'editor'));
	const rejected = $derived(form && 'rejected' in form ? form.rejected : undefined);
	const rejectedNotes = $derived(form && 'rejectedNotes' in form ? form.rejectedNotes : undefined);
	const slicerLink = $derived(form && 'slicerLink' in form ? form.slicerLink : undefined);
	const title = $derived(model.title ?? model.name);
</script>

<svelte:head>
	<title>{title} · Benchytheca</title>
</svelte:head>

<main>
	{#if model.folderExists}
		<Breadcrumbs locale={data.locale} folder={model.folder} />
	{/if}

	<div class="heading">
		<h1>{title}</h1>
		{#if !model.missing}
			<span class="links">
				<a href="/models/{model.id}/file" download>{t.download}</a>
				<!-- Slicers only run on computers -->
				<form
					class="slicer"
					method="POST"
					action="?/openInSlicer"
					{@attach enhance(() => async ({ result, update }) => {
						await update({ reset: false, invalidateAll: false });
						if (result.type === 'success') location.href = String(result.data?.slicerLink);
					})}
				>
					<button class="link">{t.openInSlicer}</button>
				</form>
				{#if mayEdit && data.writable}
					<a href="/organize?model={model.id}">{t.organize}</a>
				{/if}
			</span>
		{/if}
	</div>

	{#if slicerLink}
		<p role="status">
			{t.slicerOpens}
			<a href={slicerLink}>{t.slicerOpen}</a>
		</p>
	{/if}

	{#if model.trashed}
		<p class="problem">
			{t.trashedModel}
			{#if mayEdit}<a href="/trash">{t.trash}</a>{/if}
		</p>
	{:else if model.missing}
		<p class="problem">{t.missingModel(model.folder || t.models)}</p>
	{:else}
		{#key `${model.id} ${model.checksum}`}
			<ModelViewer locale={data.locale} {model} {mayEdit} />
		{/key}
	{/if}

	{#if model.tags.length}
		<ul class="tags" aria-label={t.tags}>
			{#each model.tags as tag (tag)}
				<li><a href={searchHref({ tags: [tag] })}>{tag}</a></li>
			{/each}
		</ul>
	{/if}

	<dl>
		{#if model.title}
			<div>
				<dt>{t.fileName}</dt>
				<dd>{model.name}</dd>
			</div>
		{/if}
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
		{#if model.source}
			<div>
				<dt>{t.source}</dt>
				<dd><a href={model.source} rel="noreferrer">{new URL(model.source).hostname}</a></dd>
			</div>
		{/if}
		{#if model.license}
			<div>
				<dt>{t.license}</dt>
				<dd>{model.license}</dd>
			</div>
		{/if}
		{#if model.copies.length}
			<div>
				<dt>{t.alsoIn.replace(':', '')}</dt>
				{#each model.copies as copy (copy)}
					<dd><a href={folderHref(parentOf(copy))}>{copy}</a></dd>
				{/each}
			</div>
		{/if}
	</dl>

	<!-- Closes again once the changes are saved -->
	{#key `${model.id} ${model.notes}`}
		<section aria-label={t.notes}>
			{#if model.notes}<p class="notes">{model.notes}</p>{/if}
			<details open={rejectedNotes != null}>
				<summary>{model.notes ? t.editNotes : t.addNotes}</summary>
				<form method="POST" action="?/saveNotes" {@attach enhance()}>
					{#if rejectedNotes != null}
						<p class="problem" role="alert">{t.metadataErrors.tooLong}</p>
					{/if}
					<label>
						{t.notes}
						<textarea
							name="notes"
							rows="6"
							maxlength="20000"
							value={rejectedNotes ?? model.notes}
							aria-describedby="notes-hint"></textarea>
						<small id="notes-hint">{t.notesHint}</small>
					</label>
					<button class="primary">{t.save}</button>
				</form>
			</details>
		</section>
	{/key}

	{#if mayEdit}
		{#key JSON.stringify([model.id, model.title, model.source, model.license, model.tags])}
			<details open={rejected != null}>
				<summary>{t.edit}</summary>
				<MetadataForm locale={data.locale} {model} knownTags={data.knownTags} {rejected} />
			</details>
		{/key}
	{/if}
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

	.links {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.25rem 1rem;
	}

	.link {
		min-height: 0;
		padding: 0;
		border: none;
		background: none;
		color: var(--accent);
		text-decoration: underline;
	}

	@media (hover: none) and (pointer: coarse) {
		.slicer {
			display: none;
		}
	}

	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.tags a {
		display: block;
		padding: 0.25rem 0.75rem;
		border: 1px solid var(--border);
		border-radius: 1rem;
		background: var(--surface);
		color: inherit;
		text-decoration: none;
	}

	.notes {
		max-width: 45rem;
		white-space: pre-wrap;
	}

	form {
		display: grid;
		justify-items: start;
		gap: 1rem;
		max-width: 40rem;
		padding: 0.5rem 0;
	}

	label {
		display: grid;
		gap: 0.25rem;
		width: 100%;
	}

	small {
		color: var(--muted);
	}

	summary {
		padding: 0.5rem 0;
		cursor: pointer;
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
