<script lang="ts">
	import { onMount } from 'svelte';
	import { messages, type Locale } from './i18n.ts';

	/** `origin` is the address the server is set up for */
	let { locale, origin }: { locale: Locale; origin: string } = $props();
	const t = $derived(messages[locale]);

	// Only the browser knows for sure which address is in use, as proxies may change it
	let actual = $state<string>();
	onMount(() => {
		actual = location.origin;
	});
</script>

{#if actual && actual !== origin}
	<div role="alert">
		<strong>{t.wrongAddress}</strong>
		<p>{t.openAt} <a href={origin}>{origin}</a></p>
		<p>{t.orSetOrigin} <code>ORIGIN={actual}</code></p>
	</div>
{/if}

<style>
	div {
		padding: 0.75rem 1rem;
		border-bottom: 2px solid var(--danger);
		background: var(--surface);
		overflow-wrap: anywhere;
	}

	p {
		margin: 0.25rem 0 0;
	}

	strong {
		color: var(--danger);
	}

	a {
		color: var(--accent);
	}
</style>
