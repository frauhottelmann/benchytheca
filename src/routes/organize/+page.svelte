<script lang="ts">
	import { enhance } from '$app/forms';
	import { messages } from '#lib/i18n.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = $derived(messages[data.locale]);
	const { entries, others, models } = $derived(form?.chosen ?? data.linked);
	const failures = $derived((form && 'failures' in form && form.failures) || []);
	const name = $derived(form && 'name' in form ? form.name : undefined);
	const target = $derived(form && 'target' in form ? form.target : undefined);
	const groupProblem = $derived(form && 'groupProblem' in form ? form.groupProblem : undefined);
	const objectTitle = $derived(
		(form && 'title' in form && form.title) ||
			(entries.length === 1 && entries[0].kind === 'folder' ? entries[0].base : '')
	);
	const nameTaken = $derived(failures.some(({ suggestion }) => suggestion));

	// Folders cannot go into themselves, so these are not offered
	const moving = $derived(
		entries.filter(({ kind }) => kind === 'folder').map(({ path }) => `${path}/`)
	);
	const targets = $derived(
		data.folders.filter(({ path }) => !moving.some((folder) => `${path}/`.startsWith(folder)))
	);
</script>

<svelte:head>
	<title>{t.organize} · Benchytheca</title>
</svelte:head>

{#snippet selected()}
	{#each entries as { kind, id } (`${kind} ${id}`)}
		<input type="hidden" name={kind === 'file' ? 'model' : 'folder'} value={id} />
	{/each}
{/snippet}

<main>
	<h1>{t.organize}</h1>

	{#if failures.length}
		<div role="alert">
			<p>{t.notChanged}</p>
			<ul>
				{#each failures as { path, code } (path)}
					<li><strong>{path}</strong>: {t.addErrors[code]}</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if entries.length}
		<ul class="entries" aria-label={t.selection}>
			{#each entries as { kind, id, path } (`${kind} ${id}`)}
				<li>
					{#if kind === 'folder'}<span aria-hidden="true">📁</span>{/if}
					{path}
				</li>
			{/each}
		</ul>

		{#if models.ids.length}
			<section>
				<h2>{t.group}</h2>
				<p>{t.groupHint(models.ids.length)}</p>
				{#if models.objects.length}<p>{t.groupedAlready(models.objects.join(', '))}</p>{/if}
				{#if groupProblem}<p role="alert">{t.metadataErrors[groupProblem]}</p>{/if}
				<form method="POST" action="?/group" {@attach enhance()}>
					{@render selected()}
					<label>
						{t.newObject}
						<input name="title" value={objectTitle} autocomplete="off" maxlength="200" required />
					</label>
					<button>{t.createObject}</button>
				</form>
				{#if data.objects.length}
					<form method="POST" action="?/group" {@attach enhance()}>
						{@render selected()}
						<label>
							{t.existingObject}
							<select name="object">
								{#each data.objects as object (object.id)}
									<option value={object.id}>{object.title}</option>
								{/each}
							</select>
						</label>
						<button>{t.addToObject}</button>
					</form>
				{/if}
			</section>
		{/if}

		{#if data.writable}
			{#if entries.length === 1}
				<form method="POST" action="?/rename" {@attach enhance()}>
					<h2>{t.rename}</h2>
					{@render selected()}
					<label>
						{t.name}
						<span class="name">
							<input name="name" value={name ?? entries[0].base} autocomplete="off" required />
							{entries[0].extension}
						</span>
					</label>
					{#if entries[0].kind === 'file'}<small>{t.renameFileHint}</small>{/if}
					<button>{t.rename}</button>
				</form>
			{/if}

			<form method="POST" action="?/move" {@attach enhance()}>
				<h2>{t.move}</h2>
				{@render selected()}
				<label>
					{t.targetFolder}
					<select name="target">
						{#each targets as folder (folder.id)}
							<option value={folder.id} selected={folder.id === target}>
								{folder.path || t.models}
							</option>
						{/each}
					</select>
				</label>
				<div class="buttons">
					<button>{t.move}</button>
					{#if target && nameTaken}
						<button name="freeName" value="1">{t.moveToFreeName}</button>
					{/if}
				</div>
			</form>

			<form method="POST" action="?/delete" {@attach enhance()}>
				<h2>{t.delete}</h2>
				{@render selected()}
				<p>{t.deleteHint(data.keepDays)}</p>
				{#if others}<p><strong>{t.deleteOthers(others)}</strong></p>{/if}
				<button class="danger">{t.toTrash}</button>
			</form>
		{/if}
	{:else if !failures.length}
		<p>{t.nothingSelected}</p>
	{/if}
	<a href="/folders">{t.backToStart}</a>
</main>

<style>
	main {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1.5rem;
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
		margin: 0;
		padding-left: 1.25rem;
	}

	.entries {
		max-height: 15rem;
		overflow-y: auto;
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--border);
		border-radius: 0.375rem;
		background: var(--surface);
		list-style: none;
	}

	section,
	form {
		display: grid;
		justify-items: start;
		gap: 0.75rem;
	}

	section form {
		width: 100%;
	}

	label {
		display: grid;
		gap: 0.25rem;
		width: 100%;
	}

	.name {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	small {
		color: var(--muted);
	}

	a {
		color: var(--accent);
	}

	[role='alert'] {
		color: var(--danger);
	}

	.danger {
		border-color: var(--danger);
		color: var(--danger);
	}
</style>
