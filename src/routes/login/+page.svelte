<script lang="ts">
	import { enhance } from '$app/forms';
	import { messages } from '#lib/i18n.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = $derived(messages[data.locale]);
</script>

<svelte:head>
	<title>{t.signIn} · Benchytheca</title>
</svelte:head>

<main>
	<h1>Benchytheca</h1>
	<form method="POST" {@attach enhance()}>
		<label for="password">{t.password}</label>
		<input
			id="password"
			name="password"
			type="password"
			autocomplete="current-password"
			required
			aria-describedby={form?.error ? 'login-error' : undefined}
		/>
		{#if form?.error}
			<p id="login-error" role="alert">{t[form.error]}</p>
		{/if}
		<button class="primary">{t.signIn}</button>
	</form>
</main>

<style>
	main {
		max-width: 24rem;
		margin: 15vh auto 0;
		padding: 1rem;
	}

	form {
		display: grid;
		gap: 0.75rem;
	}

	label {
		font-weight: 600;
	}

	p {
		margin: 0;
		color: var(--danger);
	}
</style>
