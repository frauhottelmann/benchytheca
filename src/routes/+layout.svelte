<script lang="ts">
	import '../app.css';
	import { enhance } from '$app/forms';
	import { messages } from '#lib/i18n.ts';
	import favicon from '#lib/assets/favicon.svg';
	import LanguagePicker from '#lib/LanguagePicker.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	const t = $derived(messages[data.locale]);
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if data.authenticated}
	<header>
		<a href="/">Benchytheca</a>
		<form method="POST" action="/logout" {@attach enhance()}>
			<button>{t.signOut}</button>
		</form>
	</header>
{/if}

{@render children()}

<footer>
	<LanguagePicker locale={data.locale} chosen={data.chosenLocale} />
	<p><a href="/licenses" data-sveltekit-reload>{t.licenses}</a></p>
</footer>

<style>
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.5rem 1rem;
		border-bottom: 1px solid var(--border);
		background: var(--surface);
	}

	footer {
		padding: 2rem 1rem 1rem;
	}

	footer p {
		margin: 1rem 0 0;
		text-align: center;
	}

	footer a {
		color: var(--muted);
	}

	header a {
		color: inherit;
		font-size: 1.125rem;
		font-weight: 700;
		text-decoration: none;
	}
</style>
