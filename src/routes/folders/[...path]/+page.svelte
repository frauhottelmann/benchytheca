<script lang="ts">
	import { enhance } from '$app/forms';
	import Breadcrumbs from '#lib/Breadcrumbs.svelte';
	import FolderTree from '#lib/FolderTree.svelte';
	import { formatSize } from '#lib/format.ts';
	import { messages } from '#lib/i18n.ts';
	import MissingPreviews from '#lib/MissingPreviews.svelte';
	import { folderHref, nameOf, parentOf, zipHref } from '#lib/paths.ts';
	import { atLeast } from '#lib/roles.ts';
	import { searchHref } from '#lib/search.ts';
	import ScanStatus from '#lib/ScanStatus.svelte';
	import Upload from '#lib/Upload.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = $derived(messages[data.locale]);
	const mayEdit = $derived(atLeast(data.user!.role, 'editor'));
	const mayChange = $derived(data.writable && mayEdit);
	const title = $derived(nameOf(data.path) || t.models);
</script>

<svelte:head>
	<title>{title} · Benchytheca</title>
</svelte:head>

<div class="layout">
	<nav class="tree" aria-label={t.folders}>
		<a href={folderHref('')} aria-current={data.path === '' ? 'page' : undefined}>{t.models}</a>
		<FolderTree nodes={data.tree} current={data.path} />
	</nav>

	<main>
		<ScanStatus locale={data.locale} mayScan={mayEdit} scan={data.scan} />
		{#if mayEdit && (data.issues.missing || data.issues.duplicates || data.issues.trash)}
			<p class="links">
				{#if data.issues.missing}
					<a href="/missing">{t.filesMissing(data.issues.missing)}</a>
				{/if}
				{#if data.issues.duplicates}
					<a href="/duplicates">{t.filesDuplicated(data.issues.duplicates)}</a>
				{/if}
				{#if data.issues.trash}
					<a href="/trash">{t.trashCount(data.issues.trash)}</a>
				{/if}
			</p>
		{/if}

		{#if data.path}
			<Breadcrumbs locale={data.locale} folder={parentOf(data.path)} />
		{/if}

		<div class="heading">
			<h1>{title}</h1>
			<span class="links">
				{#if data.models.length || data.subfolders.length}
					<a href={searchHref({ folder: data.path })}>{t.asGallery}</a>
					<a href={zipHref(data.path)} download>{t.downloadFolder}</a>
				{/if}
				{#if mayEdit && data.path}<a href="/organize?folder={data.id}">{t.organize}</a>{/if}
			</span>
		</div>

		{#if mayChange}
			<Upload locale={data.locale} folder={data.path} />
			{#key data.path}
				<details open={form !== null && form !== undefined}>
					<summary>{t.newFolder}</summary>
					<form method="POST" action="?/createFolder" {@attach enhance()}>
						<input
							name="name"
							value={form?.name}
							aria-label={t.name}
							aria-describedby={form ? 'folder-error' : undefined}
							autocomplete="off"
							required
						/>
						<button>{t.create}</button>
					</form>
					{#if form}
						<p id="folder-error" role="alert">{t.addErrors[form.error]}</p>
					{/if}
				</details>
			{/key}
		{/if}

		{#if data.subfolders.length}
			<ul class="subfolders" aria-label={t.folders}>
				{#each data.subfolders as { id, path, name } (path)}
					<li>
						<input
							type="checkbox"
							name="folder"
							value={id}
							form="selection"
							aria-label={t.select(name)}
						/>
						<a href={folderHref(path)}><span aria-hidden="true">📁</span> {name}</a>
					</li>
				{/each}
			</ul>
		{/if}

		{#if mayEdit}<MissingPreviews locale={data.locale} count={data.previewsMissing} />{/if}

		{#if data.models.length}
			<table>
				<thead>
					<tr>
						<th scope="col"><span class="visually-hidden">{t.selection}</span></th>
						<th scope="col"><span class="visually-hidden">{t.preview}</span></th>
						<th scope="col">{t.name}</th>
						<th scope="col" class="wide">{t.format}</th>
						<th scope="col" class="number wide">{t.size}</th>
						<th scope="col"><span class="visually-hidden">{t.download}</span></th>
					</tr>
				</thead>
				<tbody>
					{#each data.models as model (model.id)}
						<tr class={{ missing: model.missing }}>
							<td class="select">
								{#if !model.missing}
									<input
										type="checkbox"
										name="model"
										value={model.id}
										form="selection"
										aria-label={t.select(model.name)}
									/>
								{/if}
							</td>
							<td class="preview">
								{#if model.preview}
									<img src={model.preview} alt="" loading="lazy" width="64" height="64" />
								{/if}
							</td>
							<td class="name">
								<a href="/models/{model.id}">{model.title}</a>
								{#if model.title !== model.name}
									<small>{model.name}</small>
								{/if}
								<small class="narrow">
									{model.format.toUpperCase()}, {formatSize(model.size, data.locale)}
								</small>
								{#if model.object}
									<small>
										{t.partOf} <a href="/objects/{model.object.id}">{model.object.title}</a>
									</small>
								{/if}
								{#if model.copies.length}
									<small>
										{t.alsoIn}
										{#each model.copies as copy, index (copy)}
											{index ? ', ' : ''}<a href={folderHref(parentOf(copy))}>{copy}</a>
										{/each}
									</small>
								{/if}
							</td>
							<td class="wide">{model.format.toUpperCase()}</td>
							<td class="number wide">{formatSize(model.size, data.locale)}</td>
							<td class="number">
								{#if model.missing}
									<strong>{t.missing}</strong>
								{:else}
									<a
										href="/models/{model.id}/file"
										download
										aria-label="{t.download}: {model.name}"
									>
										<span class="wide">{t.download}</span>
										<svg
											class="narrow"
											viewBox="0 0 24 24"
											width="24"
											height="24"
											aria-hidden="true"
										>
											<path d="M12 4v11m-5-5 5 5 5-5M5 20h14" />
										</svg>
									</a>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{:else if !data.scan.running || data.scan.last}
			<p class="empty">{t.emptyFolder}</p>
		{/if}

		{#if data.models.length || data.subfolders.length}
			<!-- Without enhance(), as it leads to another page that shows the selection -->
			<form id="selection" method="POST" action="/collections/add?/choose">
				<button>{t.collectSelected}</button>
				{#if mayEdit}
					<button formaction="/organize?/choose">{t.organizeSelected}</button>
				{/if}
			</form>
		{/if}
	</main>
</div>

<style>
	.layout {
		display: grid;
		grid-template-columns: minmax(12rem, 18rem) minmax(0, 1fr);
	}

	.tree {
		padding: 1rem;
		border-right: 1px solid var(--border);
	}

	.tree > a {
		display: block;
		padding: 0.25rem 0.5rem;
		color: inherit;
		font-weight: 600;
		text-decoration: none;
	}

	.tree > a[aria-current] {
		color: var(--accent);
	}

	main {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 1rem;
		padding: 1rem;
	}

	main a {
		color: var(--accent);
	}

	h1,
	.subfolders,
	.empty {
		margin: 0;
	}

	h1 {
		overflow-wrap: anywhere;
	}

	.heading {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.25rem 1rem;
	}

	summary {
		padding: 0.5rem 0;
		cursor: pointer;
	}

	details form {
		display: flex;
		gap: 0.5rem;
		max-width: 30rem;
	}

	details p {
		margin: 0.5rem 0 0;
		color: var(--danger);
	}

	.links {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1rem;
	}

	.subfolders {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
		gap: 0.5rem;
		padding: 0;
		list-style: none;
	}

	.subfolders a {
		flex: 1;
		min-width: 0;
		height: 100%;
		padding: 0.625rem 0.75rem;
		border: 1px solid var(--border);
		border-radius: 0.375rem;
		background: var(--surface);
		color: inherit;
		overflow-wrap: anywhere;
		text-decoration: none;
	}

	.subfolders li {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	input[type='checkbox'] {
		flex: none;
		width: 1.5rem;
		min-height: 1.5rem;
		margin: 0;
		accent-color: var(--accent);
	}

	.select {
		width: 2.5rem;
	}

	#selection {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		padding: 0.5rem 0;
		background: var(--bg);
	}

	main:has(input[type='checkbox']:checked) #selection {
		position: sticky;
		bottom: 0;
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	th,
	td {
		padding: 0.5rem;
		border-bottom: 1px solid var(--border);
		text-align: left;
		vertical-align: top;
	}

	.number {
		text-align: right;
		white-space: nowrap;
	}

	.preview {
		width: 5rem;
	}

	.preview img {
		display: block;
		object-fit: contain;
	}

	.name {
		overflow-wrap: anywhere;
	}

	small {
		display: block;
		color: var(--muted);
	}

	svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
	}

	.narrow {
		display: none;
	}

	.missing,
	.empty {
		color: var(--muted);
	}

	.missing strong {
		color: var(--danger);
	}

	@media (max-width: 48rem) {
		/* Subfolders and breadcrumbs offer the same links */
		.tree {
			display: none;
		}

		.layout {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	@media (max-width: 36rem) {
		/* Format and size are shown below the name instead */
		.wide {
			display: none;
		}

		.narrow {
			display: block;
		}

		th,
		td {
			padding-inline: 0.25rem;
		}

		td a:has(svg) {
			display: inline-block;
			padding: 0.625rem;
		}
	}
</style>
