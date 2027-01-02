<script lang="ts">
	import { messages } from '#lib/i18n.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = $derived(messages[data.locale]);
</script>

<svelte:head>
	<title>{t.account} · Benchytheca</title>
</svelte:head>

<main>
	<h1>{data.user?.name}</h1>
	{#if data.passwordChanged}<p role="status">{t.passwordChanged}</p>{/if}
	<dl>
		<div>
			<dt>{t.role}</dt>
			<dd>{t.roles[data.user!.role]}</dd>
		</div>
		<div>
			<dt>{t.twoFactor}</dt>
			<dd>{data.twoFactor ? t.twoFactorOn : t.twoFactorOff}</dd>
			{#if data.twoFactor}<dd>{t.recoveryCodesLeft(data.recoveryCodesLeft)}</dd>{/if}
		</div>
	</dl>
	<ul>
		<li><a href="/account/password">{t.changePassword}</a></li>
		<li><a href="/account/two-factor">{t.twoFactor}</a></li>
		{#if data.user?.role === 'admin'}<li><a href="/users">{t.manageUsers}</a></li>{/if}
	</ul>
</main>

<style>
	main {
		display: grid;
		gap: 1rem;
		max-width: 40rem;
		margin: 0 auto;
		padding: 1rem;
	}

	h1,
	p,
	dl,
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	dl {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem 2.5rem;
	}

	dt {
		color: var(--muted);
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li a {
		display: block;
		padding: 0.625rem 0;
		color: var(--accent);
	}
</style>
