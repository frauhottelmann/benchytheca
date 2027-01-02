<script lang="ts">
	import { enhance } from '$app/forms';
	import { messages } from '#lib/i18n.ts';
	import { ROLES, type Role } from '#lib/roles.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = $derived(messages[data.locale]);
	const created = $derived(form && 'created' in form ? form.created : undefined);
	const problem = $derived(form && 'problem' in form ? form.problem : undefined);
</script>

<svelte:head>
	<title>{t.users} · Benchytheca</title>
</svelte:head>

{#snippet fields(name: string, role: Role)}
	<label>
		{t.name}
		<input
			name="name"
			value={name}
			autocomplete="off"
			autocapitalize="none"
			maxlength="50"
			required
		/>
	</label>
	<label>
		{t.role}
		<select name="role">
			{#each ROLES as value (value)}
				<option {value} selected={value === role}>{t.roles[value]}: {t.roleHints[value]}</option>
			{/each}
		</select>
	</label>
{/snippet}

<main>
	<h1>{t.users}</h1>

	{#if created}
		<section class="password" role="status">
			<p>{t.firstPassword(created.name)} <code>{created.password}</code></p>
			<p>{t.firstPasswordHint}</p>
		</section>
	{/if}

	<ul aria-label={t.users}>
		{#each data.users as user (user.id)}
			<li>
				<strong>{user.name}</strong>
				{#if user.self}({t.you}){/if}
				<small>
					{t.roles[user.role]}{user.twoFactor ? `, ${t.twoFactor}` : ''}{user.mustChangePassword
						? `, ${t.passwordPending}`
						: ''}
				</small>
				<!-- Closes again once something has changed -->
				{#key JSON.stringify(user)}
					<details open={problem?.id === user.id}>
						<summary>{t.manage(user.name)}</summary>
						{#if problem?.id === user.id}
							<p class="problem" role="alert">{t.userErrors[problem.code]}</p>
						{/if}
						<form method="POST" action="?/update" {@attach enhance()}>
							<input type="hidden" name="id" value={user.id} />
							{@render fields(user.name, user.role)}
							<button>{t.save}</button>
						</form>
						{#if !user.self}
							<form method="POST" action="?/resetPassword" {@attach enhance()}>
								<input type="hidden" name="id" value={user.id} />
								<small id="reset-{user.id}">{t.resetPasswordHint}</small>
								<button aria-describedby="reset-{user.id}">{t.resetPassword}</button>
							</form>
							{#if user.twoFactor}
								<form method="POST" action="?/resetTwoFactor" {@attach enhance()}>
									<input type="hidden" name="id" value={user.id} />
									<button>{t.resetTwoFactor}</button>
								</form>
							{/if}
							<form method="POST" action="?/remove" {@attach enhance()}>
								<input type="hidden" name="id" value={user.id} />
								<label class="confirm">
									<input type="checkbox" name="confirmed" required />
									{t.removeUserConfirm(user.name)}
								</label>
								<button class="danger">{t.removeUser}</button>
							</form>
						{/if}
					</details>
				{/key}
			</li>
		{/each}
	</ul>

	<form method="POST" action="?/create" {@attach enhance()}>
		<h2>{t.newUser}</h2>
		{#if problem?.id === 0}
			<p class="problem" role="alert">{t.userErrors[problem.code]}</p>
		{/if}
		{@render fields(problem?.id === 0 ? problem.name : '', 'viewer')}
		<button class="primary">{t.create}</button>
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
	h2,
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}

	h2 {
		font-size: 1.25rem;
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

	ul {
		width: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		padding: 0.75rem 0;
		border-bottom: 1px solid var(--border);
		overflow-wrap: anywhere;
	}

	li small {
		display: block;
	}

	summary {
		padding: 0.5rem 0;
		cursor: pointer;
	}

	details form {
		padding: 1rem 0;
	}

	.password {
		display: grid;
		gap: 0.5rem;
		padding: 1rem;
		border: 1px solid var(--accent);
		border-radius: 0.375rem;
	}

	code {
		font-size: 1.25rem;
	}

	.confirm {
		grid-template-columns: auto 1fr;
		align-items: start;
		gap: 0.75rem;
	}

	.confirm input {
		width: 1.5rem;
		min-height: 1.5rem;
		margin: 0;
		accent-color: var(--accent);
	}

	.danger {
		border-color: var(--danger);
		color: var(--danger);
	}
</style>
