<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatAgo } from '#lib/format.ts';
	import { messages } from '#lib/i18n.ts';
	import { toggleAll } from '#lib/selection.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = $derived(messages[data.locale]);
	const problems = $derived(new Map(form?.failures.map(({ id, code }) => [id, code])));
	const nameTaken = $derived(form?.failures.some(({ suggestion }) => suggestion));

	let element = $state<HTMLFormElement>();
</script>

<svelte:head>
	<title>{t.trash} · Benchytheca</title>
</svelte:head>

<main>
	<h1>{t.trash}</h1>
	{#if data.entries.length}
		<p>{t.trashHint(data.keepDays)}</p>
		<form bind:this={element} method="POST" action="?/restore" {@attach enhance()}>
			<ul aria-label={t.trash}>
				{#each data.entries as entry (entry.id)}
					<li>
						<input
							type="checkbox"
							name="id"
							value={entry.id}
							checked={problems.has(entry.id)}
							aria-label={t.select(entry.path)}
						/>
						<div>
							{entry.path}
							{#if entry.kind === 'folder'}<small>{t.folderWith(entry.models)}</small>{/if}
							<small>
								{t.trashedBy(formatAgo(entry.secondsAgo, data.locale), entry.deletedBy)}
							</small>
							{#if problems.has(entry.id)}<small class="problem" role="alert">
									{t.addErrors[problems.get(entry.id)!]}
								</small>{/if}
						</div>
					</li>
				{/each}
			</ul>
			{#if data.writable}
				<div class="buttons">
					<button class="primary" formnovalidate>{t.restore}</button>
					{#if nameTaken}
						<button name="freeName" value="1" formnovalidate>{t.restoreToFreeName}</button>
					{/if}
					<button type="button" class="script" onclick={() => toggleAll(element!, 'id')}>
						{t.selectAll}
					</button>
				</div>
				{#if data.user?.role === 'admin'}
					<label>
						<input type="checkbox" name="confirmed" required />
						{t.purgeConfirm}
					</label>
					<button class="danger" formaction="?/purge">{t.purge}</button>
				{/if}
			{/if}
		</form>
	{:else}
		<p>{t.trashEmpty}</p>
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

	form {
		display: grid;
		justify-items: start;
		gap: 1rem;
	}

	ul {
		width: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li,
	label {
		display: flex;
		align-items: start;
		gap: 0.75rem;
		overflow-wrap: anywhere;
	}

	li {
		padding: 0.75rem 0;
		border-bottom: 1px solid var(--border);
	}

	li div {
		min-width: 0;
	}

	small {
		display: block;
		color: var(--muted);
	}

	small.problem {
		color: var(--danger);
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.danger {
		border-color: var(--danger);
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
