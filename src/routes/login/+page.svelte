<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<svelte:head>
	<title>Anmelden · Benchytheca</title>
</svelte:head>

<main>
	<h1>Benchytheca</h1>
	<form method="POST" {@attach enhance()}>
		<label for="password">Passwort</label>
		<input
			id="password"
			name="password"
			type="password"
			autocomplete="current-password"
			required
			aria-describedby={form?.message ? 'login-error' : undefined}
		/>
		{#if form?.message}
			<p id="login-error" role="alert">{form.message}</p>
		{/if}
		<button class="primary">Anmelden</button>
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
