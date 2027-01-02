<script lang="ts">
	import '../app.css';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { browser } from '$app/env';
	import { onMount } from 'svelte';
	import { keepEarlyInput } from '#lib/early-input.ts';
	import { messages } from '#lib/i18n.ts';
	import AddressWarning from '#lib/AddressWarning.svelte';
	import favicon from '#lib/assets/favicon.svg';
	import LanguagePicker from '#lib/LanguagePicker.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	const t = $derived(messages[data.locale]);
	// Here, because this runs before all pages start and is mounted after them
	if (browser) onMount(keepEarlyInput());
	const section = $derived(page.route.id?.split('/')[1]);
	/** Lets the search offer the folder that is being looked at */
	const folder = $derived(section === 'folders' ? page.params.path : undefined);
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<AddressWarning locale={data.locale} origin={data.origin} />

{#if data.user}
	<header>
		<a class="brand" href="/">Benchytheca</a>
		<nav aria-label={t.mainMenu}>
			<a href="/folders" aria-current={section === 'folders' ? 'page' : undefined}>{t.folders}</a>
			<a href="/search" aria-current={section === 'search' ? 'page' : undefined}>{t.allModels}</a>
			<a href="/collections" aria-current={section === 'collections' ? 'page' : undefined}>
				{t.collections}
			</a>
		</nav>
		{#if section !== 'search'}
			<search>
				<form action="/search">
					<input type="search" name="q" aria-label={t.searchTerm} placeholder={t.search} required />
					{#if folder}<input type="hidden" name="from" value={folder} />{/if}
					<button class="visually-hidden" tabindex="-1">{t.search}</button>
				</form>
			</search>
		{/if}
		<a
			class="account"
			href="/account"
			aria-label="{t.account}: {data.user.name}"
			aria-current={section === 'account' || section === 'users' ? 'page' : undefined}
		>
			{data.user.name}
		</a>
		<form class="logout" method="POST" action="/logout" {@attach enhance()}>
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
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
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
		text-decoration: none;
	}

	.brand {
		font-size: 1.125rem;
		font-weight: 700;
	}

	nav {
		display: flex;
		gap: 1rem;
	}

	.account {
		max-width: 10rem;
		margin-left: auto;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	header a[aria-current] {
		color: var(--accent);
		font-weight: 600;
	}

	search {
		flex: 1 1 6rem;
		max-width: 24rem;
	}
</style>
