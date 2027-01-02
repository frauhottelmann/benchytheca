<script lang="ts">
	import { enhance } from '$app/forms';
	import { messages, type CollectionErrorCode, type Locale } from './i18n.ts';

	interface Props {
		locale: Locale;
		/** Of the model or object */
		id: number;
		/** All collections of the user */
		collections: { id: number; name: string; chosen: boolean }[];
		/** What was entered before, if it could not be saved */
		rejected?: { problem: CollectionErrorCode; chosen: number[]; newName: string };
	}

	let { locale, id, collections, rejected }: Props = $props();
	const t = $derived(messages[locale]);
	const chosen = $derived(collections.filter((collection) => collection.chosen));
</script>

<!-- Closes again once the changes are saved -->
{#key JSON.stringify([id, collections])}
	<section aria-label={t.collections}>
		{#if chosen.length}
			<ul>
				<li class="label" aria-hidden="true">{t.collections}:</li>
				{#each chosen as collection (collection.id)}
					<li><a href="/collections/{collection.id}">{collection.name}</a></li>
				{/each}
			</ul>
		{/if}
		<details open={rejected != null}>
			<summary>{chosen.length ? t.chooseCollections : t.addToCollection}</summary>
			<form method="POST" action="?/setCollections" {@attach enhance()}>
				{#if rejected}
					<p role="alert">{t.collectionErrors[rejected.problem]}</p>
				{/if}
				{#each collections as collection (collection.id)}
					<label class="choice">
						<input
							type="checkbox"
							name="collection"
							value={collection.id}
							checked={rejected ? rejected.chosen.includes(collection.id) : collection.chosen}
						/>
						{collection.name}
					</label>
				{/each}
				<label>
					{t.newCollection}
					<input
						name="newCollection"
						value={rejected?.newName}
						autocomplete="off"
						maxlength="100"
						aria-describedby="collections-hint"
					/>
					<small id="collections-hint">{t.collectionsHint}</small>
				</label>
				<button class="primary">{t.apply}</button>
			</form>
		</details>
	</section>
{/key}

<style>
	section,
	label {
		overflow-wrap: anywhere;
	}

	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.label {
		color: var(--muted);
	}

	a {
		color: var(--accent);
	}

	summary {
		padding: 0.5rem 0;
		cursor: pointer;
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

	.choice {
		display: flex;
		align-items: start;
		gap: 0.75rem;
	}

	input[type='checkbox'] {
		flex: none;
		width: 1.5rem;
		min-height: 1.5rem;
		margin: 0;
		accent-color: var(--accent);
	}

	p {
		margin: 0;
		color: var(--danger);
	}

	small {
		color: var(--muted);
	}
</style>
