<script lang="ts">
	import { enhance } from '$app/forms';
	import { messages } from '#lib/i18n.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = $derived(messages[data.locale]);
	const error = $derived(data.waiting ? form?.error : 'expired');
</script>

<svelte:head>
	<title>{t.signIn} · Benchytheca</title>
</svelte:head>

<main>
	<h1>Benchytheca</h1>
	{#if error}
		<p id="code-error" class="problem" role="alert">{t.signInErrors[error]}</p>
	{/if}
	{#if data.waiting}
		<form method="POST" {@attach enhance()}>
			<label>
				{t.code}
				<!-- Not a numeric keyboard, as recovery codes contain letters -->
				<input
					name="code"
					autocomplete="one-time-code"
					autocapitalize="none"
					spellcheck="false"
					required
					aria-describedby="code-hint {error ? 'code-error' : ''}"
				/>
				<small id="code-hint">{t.codeHint}</small>
			</label>
			<button class="primary">{t.signIn}</button>
		</form>
	{/if}
	<a href="/login">{t.backToSignIn}</a>
</main>

<style>
	main {
		display: grid;
		justify-items: start;
		gap: 1rem;
		max-width: 24rem;
		margin: 15vh auto 0;
		padding: 1rem;
	}

	h1,
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}

	a {
		color: var(--accent);
	}

	form {
		display: grid;
		justify-items: start;
		gap: 1rem;
		width: 100%;
		max-width: 24rem;
	}

	label {
		display: grid;
		gap: 0.25rem;
		width: 100%;
	}

	small {
		color: var(--muted);
	}

	.problem {
		color: var(--danger);
	}
</style>
