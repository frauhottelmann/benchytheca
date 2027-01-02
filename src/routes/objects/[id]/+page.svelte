<script lang="ts">
	import { enhance } from '$app/forms';
	import Gallery from '#lib/Gallery.svelte';
	import CollectionPicker from '#lib/CollectionPicker.svelte';
	import { messages } from '#lib/i18n.ts';
	import MetadataForm from '#lib/MetadataForm.svelte';
	import Notes from '#lib/Notes.svelte';
	import { atLeast } from '#lib/roles.ts';
	import { searchHref } from '#lib/search.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = $derived(messages[data.locale]);
	const object = $derived(data.object);
	const mayEdit = $derived(atLeast(data.user!.role, 'editor'));
	const rejected = $derived(form && 'rejected' in form ? form.rejected : undefined);
	const rejectedCollections = $derived(
		form && 'rejectedCollections' in form ? form.rejectedCollections : undefined
	);
	const rejectedNotes = $derived(form && 'rejectedNotes' in form ? form.rejectedNotes : undefined);
	const printed = $derived(data.files.filter((file) => file.printed).length);
	const covers = $derived(data.files.filter(({ preview }) => preview));
</script>

<svelte:head>
	<title>{object.title} · Benchytheca</title>
</svelte:head>

<main>
	<div class="heading">
		<h1>{object.title}</h1>
		{#if data.files.length}
			<a href="/objects/{object.id}/download" download>{t.downloadObject}</a>
		{/if}
	</div>

	{#if object.tags.length}
		<ul class="tags" aria-label={t.tags}>
			{#each object.tags as tag (tag)}
				<li><a href={searchHref({ tags: [tag] })}>{tag}</a></li>
			{/each}
		</ul>
	{/if}

	{#if object.source || object.license}
		<dl>
			{#if object.source}
				<div>
					<dt>{t.source}</dt>
					<dd><a href={object.source} rel="noreferrer">{new URL(object.source).hostname}</a></dd>
				</div>
			{/if}
			{#if object.license}
				<div>
					<dt>{t.license}</dt>
					<dd>{object.license}</dd>
				</div>
			{/if}
		</dl>
	{/if}

	<Notes locale={data.locale} id={object.id} notes={object.notes} rejected={rejectedNotes} />
	<CollectionPicker
		locale={data.locale}
		id={object.id}
		collections={data.collections}
		rejected={rejectedCollections}
	/>

	<h2>{t.files(data.files.length)}</h2>
	{#if data.files.length}
		<Gallery locale={data.locale} label={t.filesOfObject} entries={data.files} />
	{/if}
	{#if printed}<p>{t.printedOf(printed, data.files.length)}</p>{/if}
	{#if data.gone}<p class="muted">{t.objectFilesGone(data.gone)}</p>{/if}

	{#if mayEdit}
		{#key JSON.stringify([object.id, object.title, object.source, object.license, object.tags])}
			<details open={rejected != null}>
				<summary>{t.edit}</summary>
				<MetadataForm locale={data.locale} model={object} knownTags={data.knownTags} {rejected} />
			</details>
		{/key}

		<details>
			<summary>{t.manageFiles}</summary>
			<div class="forms">
				{#if covers.length}
					<form method="POST" action="?/setCover" {@attach enhance()}>
						<label class="field">
							{t.cover}
							<select name="cover">
								<option value="">{t.coverAutomatic}</option>
								{#each covers as { id, title } (id)}
									<option value={id} selected={id === object.coverId}>{title}</option>
								{/each}
							</select>
						</label>
						<button>{t.setCover}</button>
					</form>
				{/if}
				{#if data.files.length}
					<form method="POST" action="?/remove" {@attach enhance()}>
						<fieldset>
							<legend>{t.filesOfObject}</legend>
							{#each data.files as { id, title, folder } (id)}
								<label>
									<input type="checkbox" name="model" value={id} />
									<span>{title} <small>{folder || t.models}</small></span>
								</label>
							{/each}
						</fieldset>
						<button>{t.removeFromObject}</button>
					</form>
				{/if}
				<form method="POST" action="?/dissolve" {@attach enhance()}>
					<label>
						<input type="checkbox" name="confirmed" required />
						{t.dissolveConfirm}
					</label>
					<button class="danger">{t.dissolve}</button>
				</form>
			</div>
		</details>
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
	h2,
	p,
	dl,
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	h2 {
		font-size: 1.25rem;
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

	dl {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem 2.5rem;
	}

	dt,
	small,
	.muted {
		color: var(--muted);
	}

	summary {
		padding: 0.5rem 0;
		cursor: pointer;
	}

	.forms {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 2rem;
		max-width: 40rem;
		padding: 0.5rem 0;
	}

	form,
	fieldset {
		display: grid;
		justify-items: start;
		gap: 0.75rem;
	}

	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
		overflow-wrap: anywhere;
	}

	legend {
		margin-bottom: 0.5rem;
		padding: 0;
	}

	label {
		display: flex;
		align-items: start;
		gap: 0.75rem;
	}

	.field {
		display: grid;
		gap: 0.25rem;
		width: 100%;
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
