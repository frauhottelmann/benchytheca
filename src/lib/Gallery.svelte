<script lang="ts">
	import type { Locale } from './i18n.ts';
	import { messages } from './i18n.ts';
	import { folderHref } from './paths.ts';
	import type { GalleryEntry } from './server/library/search.ts';

	let { locale, label, entries }: { locale: Locale; label?: string; entries: GalleryEntry[] } =
		$props();
	const t = $derived(messages[locale]);
</script>

<ul aria-label={label ?? t.models}>
	{#each entries as entry (`${entry.kind} ${entry.id}`)}
		<li>
			<div class="picture">
				{#if entry.preview}
					<img src={entry.preview} alt="" loading="lazy" />
				{:else}
					<span aria-hidden="true">{entry.formats.join(', ').toUpperCase()}</span>
				{/if}
			</div>
			<!-- The link covers the whole card, except for the link to the folder -->
			<a class="title" href="/{entry.kind}s/{entry.id}">{entry.title}</a>
			{#if entry.folder === null}
				<small>{t.object}: {t.files(entry.files)}</small>
			{:else}
				<a class="folder" href={folderHref(entry.folder)}>{entry.folder || t.models}</a>
			{/if}
			{#if entry.printed}
				<small class="printed">
					<span aria-hidden="true">✓</span>
					{entry.printed === entry.files ? t.printed : t.printedOf(entry.printed, entry.files)}
				</small>
			{/if}
			{#if entry.tags.length}
				<small>{entry.tags.join(', ')}</small>
			{/if}
		</li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(10rem, 45%), 1fr));
		gap: 1rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 0.125rem;
		padding: 0.75rem;
		border: 1px solid var(--border);
		border-radius: 0.375rem;
		background: var(--surface);
		overflow-wrap: anywhere;
	}

	.picture {
		display: grid;
		place-items: center;
		aspect-ratio: 1;
		margin-bottom: 0.5rem;
		color: var(--muted);
	}

	img {
		width: 100%;
		height: 100%;
		min-height: 0;
		object-fit: contain;
	}

	.title {
		color: inherit;
		font-weight: 600;
		text-decoration: none;
	}

	.title::after {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		content: '';
	}

	.title:hover {
		text-decoration: underline;
	}

	.title:focus-visible {
		outline: none;
	}

	.title:focus-visible::after {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.folder {
		position: relative;
		z-index: 1;
		align-self: start;
		color: var(--muted);
		font-size: 0.875rem;
	}

	small {
		color: var(--muted);
	}

	.printed {
		color: var(--accent);
	}
</style>
