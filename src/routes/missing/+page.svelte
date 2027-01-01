<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatAgo } from '#lib/format.ts';
	import { messages } from '#lib/i18n.ts';
	import Pager from '#lib/Pager.svelte';
	import { folderHref, nameOf, parentOf } from '#lib/paths.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = $derived(messages[data.locale]);

	let form = $state<HTMLFormElement>();

	function selectAll() {
		const boxes = [...form!.querySelectorAll<HTMLInputElement>('[name=id]')];
		const checked = !boxes.every((box) => box.checked);
		for (const box of boxes) box.checked = checked;
	}
</script>

<svelte:head>
	<title>{t.missingFiles} · Benchytheca</title>
</svelte:head>

<main>
	<h1>{t.missingFiles}</h1>
	{#if data.total}
		<p>{t.missingHint}</p>
		<form bind:this={form} method="POST" action="?/forget" {@attach enhance()}>
			<ul aria-label={t.missingFiles}>
				{#each data.entries as model (model.id)}
					<li>
						<input
							type="checkbox"
							name="id"
							value={model.id}
							aria-label={t.select(model.title ?? nameOf(model.path))}
						/>
						<div class="picture">
							{#if model.preview}<img src={model.preview} alt="" loading="lazy" />{/if}
						</div>
						<div class="text">
							<a href="/models/{model.id}">{model.title ?? nameOf(model.path)}</a>
							<small>{model.path}</small>
							<small>{t.missingSince(formatAgo(model.secondsAgo, data.locale))}</small>
							{#if model.described}<small>{t.described}</small>{/if}
							{#if model.copies.length}
								<small>
									{t.alsoIn}
									{#each model.copies as copy, index (copy)}
										{index ? ', ' : ''}<a href={folderHref(parentOf(copy))}>{copy}</a>
									{/each}
								</small>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
			<div class="actions">
				<button>{t.forget}</button>
				<button type="button" class="script" onclick={selectAll}>{t.selectAll}</button>
			</div>
		</form>
		<Pager
			locale={data.locale}
			page={data.page}
			pages={data.pages}
			href={(page) => `/missing?page=${page}`}
		/>
	{:else}
		<p>{t.nothingMissing}</p>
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

	form {
		display: grid;
		gap: 1rem;
	}

	.actions {
		position: sticky;
		bottom: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		padding: 0.5rem 0;
		background: var(--bg);
	}

	input {
		flex: none;
		width: 1.5rem;
		min-height: 1.5rem;
		margin: 0;
		accent-color: var(--accent);
	}

	@media (scripting: none) {
		.script {
			display: none;
		}
	}
</style>
