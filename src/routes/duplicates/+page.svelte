<script lang="ts">
	import { formatSize } from '#lib/format.ts';
	import { messages } from '#lib/i18n.ts';
	import Pager from '#lib/Pager.svelte';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = $derived(messages[data.locale]);

	let element = $state<HTMLFormElement>();

	function selectCopies() {
		for (const group of element!.querySelectorAll('li')) {
			const boxes = group.querySelectorAll<HTMLInputElement>('input');
			for (const [index, box] of boxes.entries()) box.checked = index > 0;
		}
	}
</script>

<svelte:head>
	<title>{t.duplicates} · Benchytheca</title>
</svelte:head>

<main>
	<h1>{t.duplicates}</h1>
	{#if data.total}
		<p>{t.duplicatesHint(formatSize(data.extra, data.locale))}</p>
		{#if form?.failures.length}
			<ul class="problem" role="alert">
				{#each form.failures as { path, code } (path)}
					<li><strong>{path}</strong>: {t.addErrors[code]}</li>
				{/each}
			</ul>
		{/if}
		<form bind:this={element} method="POST" action="?/delete" {@attach enhance()}>
			<ul aria-label={t.duplicates}>
				{#each data.entries as group (group.checksum)}
					<li>
						<div class="picture">
							{#if group.preview}<img src={group.preview} alt="" loading="lazy" />{/if}
						</div>
						<div class="text">
							<span>{group.places.length} × {formatSize(group.size, data.locale)}</span>
							{#each group.places as place (place.id)}
								<div class="place">
									{#if data.writable}
										<input
											type="checkbox"
											name="model"
											value={place.id}
											aria-label={t.select(place.path)}
										/>
									{/if}
									<div>
										<a href="/models/{place.id}">{place.path}</a>
										{#if place.described}<small>{t.described}</small>{/if}
									</div>
								</div>
							{/each}
						</div>
					</li>
				{/each}
			</ul>
			{#if data.writable}
				<div class="buttons">
					<button class="danger">{t.toTrash}</button>
					<button type="button" class="script" onclick={selectCopies}>{t.selectCopies}</button>
				</div>
			{/if}
		</form>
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

	form {
		display: grid;
		gap: 1rem;
	}

	.place {
		display: flex;
		align-items: start;
		gap: 0.75rem;
		padding: 0.25rem 0;
	}

	.place div {
		min-width: 0;
	}

	.buttons {
		position: sticky;
		bottom: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		padding: 0.5rem 0;
		background: var(--bg);
	}

	.danger {
		border-color: var(--danger);
		color: var(--danger);
	}

	.problem li {
		display: block;
		color: var(--danger);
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
