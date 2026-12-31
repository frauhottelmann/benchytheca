<script lang="ts">
	import type { Locale } from './i18n.ts';
	import { messages } from './i18n.ts';
	import { folderHref } from './paths.ts';
	import type { GalleryModel } from './server/library/search.ts';

	let { locale, models }: { locale: Locale; models: GalleryModel[] } = $props();
	const t = $derived(messages[locale]);
</script>

<ul aria-label={t.models}>
	{#each models as model (model.id)}
		<li>
			<div class="picture">
				{#if model.preview}
					<img src={model.preview} alt="" loading="lazy" />
				{:else}
					<span aria-hidden="true">{model.format.toUpperCase()}</span>
				{/if}
			</div>
			<!-- The link covers the whole card, except for the link to the folder -->
			<a class="title" href="/models/{model.id}">{model.title}</a>
			<a class="folder" href={folderHref(model.folder)}>{model.folder || t.models}</a>
			{#if model.tags.length}
				<small>{model.tags.join(', ')}</small>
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
</style>
