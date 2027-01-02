<script lang="ts">
	import { enhance } from '$app/forms';
	import { messages } from '#lib/i18n.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = $derived(messages[data.locale]);
	const problem = $derived(form && 'problem' in form ? form.problem : undefined);
	const name = $derived(form && 'name' in form ? form.name : undefined);
</script>

<svelte:head>
	<title>{t.addToCollection} · Benchytheca</title>
</svelte:head>

{#snippet selected()}
	{#each form?.chosen.models as id (id)}<input type="hidden" name="model" value={id} />{/each}
	{#each form?.chosen.folders as id (id)}<input type="hidden" name="folder" value={id} />{/each}
{/snippet}

<main>
	<h1>{t.addToCollection}</h1>

	{#if form?.chosen.count}
		<p>{t.collectHint(form.chosen.count)}</p>
		{#if data.collections.length}
			<form method="POST" action="?/add" {@attach enhance()}>
				{@render selected()}
				<label>
					{t.collection}
					<select name="collection">
						{#each data.collections as { id, name } (id)}
							<option value={id}>{name}</option>
						{/each}
					</select>
				</label>
				<button class="primary">{t.add}</button>
			</form>
		{/if}
		<form method="POST" action="?/add" {@attach enhance()}>
			{#if problem}<p role="alert">{t.collectionErrors[problem]}</p>{/if}
			{@render selected()}
			<label>
				{t.newCollection}
				<input name="name" value={name} autocomplete="off" maxlength="100" required />
			</label>
			<button>{t.createAndAdd}</button>
		</form>
	{:else}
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
	p {
		margin: 0;
	}

	a {
		color: var(--accent);
	}

	form {
		display: grid;
		justify-items: start;
		gap: 0.75rem;
	}

	label {
		display: grid;
		gap: 0.25rem;
		width: 100%;
	}

	[role='alert'] {
		color: var(--danger);
	}
</style>
