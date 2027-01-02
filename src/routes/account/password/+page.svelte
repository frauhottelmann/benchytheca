<script lang="ts">
	import { enhance } from '$app/forms';
	import { messages } from '#lib/i18n.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = $derived(messages[data.locale]);
	const problem = $derived(
		form?.accountError
			? t.accountErrors[form.accountError]
			: form?.userError && t.userErrors[form.userError]
	);
</script>

<svelte:head>
	<title>{t.changePassword} · Benchytheca</title>
</svelte:head>

<main>
	<h1>{t.changePassword}</h1>
	{#if data.mustChange}<p>{t.mustChangePassword}</p>{/if}
	{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
	<form method="POST" {@attach enhance()}>
		<!-- Tells password managers whose password this is -->
		<input
			class="visually-hidden"
			value={data.user?.name}
			autocomplete="username"
			readonly
			tabindex="-1"
			aria-hidden="true"
		/>
		{#if !data.mustChange}
			<label>
				{t.currentPassword}
				<input name="current" type="password" autocomplete="current-password" required />
			</label>
		{/if}
		<label>
			{t.newPassword}
			<input
				name="password"
				type="password"
				autocomplete="new-password"
				minlength="8"
				required
				aria-describedby="password-hint"
			/>
			<small id="password-hint">{t.newPasswordHint}</small>
		</label>
		<label>
			{t.repeatPassword}
			<input name="repeated" type="password" autocomplete="new-password" required />
		</label>
		<button class="primary">{t.changePassword}</button>
	</form>
</main>

<style>
	main {
		display: grid;
		justify-items: start;
		gap: 1rem;
		max-width: 40rem;
		margin: 0 auto;
		padding: 1rem;
	}

	h1,
	p {
		margin: 0;
		overflow-wrap: anywhere;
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
