<script lang="ts">
	import { enhance } from '$app/forms';
	import { messages, type Locale } from './i18n.ts';

	interface Props {
		locale: Locale;
		/** Of the model or object */
		id: number;
		notes: string;
		/** What was entered before, if it was too long */
		rejected?: string;
	}

	let { locale, id, notes, rejected }: Props = $props();
	const t = $derived(messages[locale]);
</script>

<!-- Closes again once the changes are saved -->
{#key `${id} ${notes}`}
	<section aria-label={t.notes}>
		{#if notes}<p class="notes">{notes}</p>{/if}
		<details open={rejected != null}>
			<summary>{notes ? t.editNotes : t.addNotes}</summary>
			<form method="POST" action="?/saveNotes" {@attach enhance()}>
				{#if rejected != null}
					<p class="problem" role="alert">{t.metadataErrors.tooLong}</p>
				{/if}
				<label>
					{t.notes}
					<textarea
						name="notes"
						rows="6"
						maxlength="20000"
						value={rejected ?? notes}
						aria-describedby="notes-hint"></textarea>
					<small id="notes-hint">{t.notesHint}</small>
				</label>
				<button class="primary">{t.save}</button>
			</form>
		</details>
	</section>
{/key}

<style>
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.notes {
		max-width: 45rem;
		white-space: pre-wrap;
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

	small {
		color: var(--muted);
	}

	summary {
		padding: 0.5rem 0;
		cursor: pointer;
	}

	.problem {
		color: var(--danger);
	}
</style>
