<script lang="ts">
	import { enhance } from '$app/forms';
	import { messages } from '#lib/i18n.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = $derived(messages[data.locale]);
	const codes = $derived(form && 'codes' in form ? form.codes : undefined);
	const error = $derived(form && 'error' in form ? form.error : undefined);
</script>

<svelte:head>
	<title>{t.twoFactor} · Benchytheca</title>
</svelte:head>

{#snippet password()}
	<label>
		{t.currentPassword}
		<input name="password" type="password" autocomplete="current-password" required />
	</label>
{/snippet}

<main>
	<h1>{t.twoFactor}</h1>
	<p>{data.enabled ? t.twoFactorOn : t.twoFactorOff}</p>
	{#if error}<p class="problem" role="alert">{t.accountErrors[error]}</p>{/if}

	{#if codes}
		<section role="status">
			<h2>{t.recoveryCodes}</h2>
			<p>{t.recoveryCodesHint}</p>
			<ul aria-label={t.recoveryCodes}>
				{#each codes as code (code)}<li><code>{code}</code></li>{/each}
			</ul>
		</section>
	{/if}

	{#if data.enabled}
		<form method="POST" action="?/renew" {@attach enhance()}>
			<h2>{t.recoveryCodesRenew}</h2>
			<p>{t.recoveryCodesLeft(data.recoveryCodesLeft)} {t.recoveryCodesRenewHint}</p>
			{@render password()}
			<button>{t.recoveryCodesRenew}</button>
		</form>
		<form method="POST" action="?/disable" {@attach enhance()}>
			<h2>{t.twoFactorDisable}</h2>
			{@render password()}
			<button>{t.twoFactorDisable}</button>
		</form>
	{:else if data.setup}
		<p>{t.twoFactorScan}</p>
		<svg
			role="img"
			aria-label={t.twoFactorQrLabel}
			viewBox="0 0 {data.setup.qr.size} {data.setup.qr.size}"
			shape-rendering="crispEdges"
		>
			<path d={data.setup.qr.path} />
		</svg>
		<a href={data.setup.uri}>{t.twoFactorOpenApp}</a>
		<p>{t.twoFactorManual} <code>{data.setup.key}</code></p>
		<form method="POST" action="?/confirm" {@attach enhance()}>
			<p>{t.twoFactorConfirm}</p>
			<label>
				{t.code}
				<input name="code" inputmode="numeric" autocomplete="one-time-code" required />
			</label>
			<button class="primary">{t.twoFactorEnable}</button>
		</form>
	{:else}
		<p>{t.twoFactorIntro}</p>
		<form method="POST" action="?/start" {@attach enhance()}>
			{@render password()}
			<button class="primary">{t.twoFactorSetUp}</button>
		</form>
	{/if}
	<a href="/account">{t.account}</a>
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

	.problem {
		color: var(--danger);
	}

	section {
		display: grid;
		gap: 0.75rem;
	}

	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	code {
		font-size: 1.125rem;
	}

	/* Apps read dark codes on a light background most reliably, so this ignores the dark mode */
	svg {
		width: 15rem;
		max-width: 100%;
		background: #fff;
		fill: #000;
	}
</style>
