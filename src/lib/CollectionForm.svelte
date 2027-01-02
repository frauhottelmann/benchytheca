<script lang="ts">
	import { enhance } from '$app/forms';
	import { messages, type CollectionErrorCode, type Locale } from './i18n.ts';

	interface Props {
		locale: Locale;
		action: string;
		/** Label of the button */
		submit: string;
		values?: { name: string; description: string };
		problem?: CollectionErrorCode;
	}

	let { locale, action, submit, values, problem }: Props = $props();
	const t = $derived(messages[locale]);
</script>

<form method="POST" {action} {@attach enhance()}>
	{#if problem}<p role="alert">{t.collectionErrors[problem]}</p>{/if}
	<label>
		{t.name}
		<input name="name" value={values?.name} autocomplete="off" maxlength="100" required />
	</label>
	<label>
		{t.description}
		<textarea name="description" rows="3" maxlength="2000" value={values?.description ?? ''}
		></textarea>
	</label>
	<button class="primary">{submit}</button>
</form>

<style>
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

	p {
		margin: 0;
		color: var(--danger);
	}
</style>
