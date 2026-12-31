<script lang="ts">
	import { messages } from '#lib/i18n.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = $derived(messages[data.locale]);
</script>

<svelte:head>
	<title>Benchytheca</title>
</svelte:head>

<main>
	<h1>{t.models}</h1>
	<p>{t.scanningNotReady}</p>
</main>

<style>
	main {
		padding: 1rem;
	}

	p {
		color: var(--muted);
	}
</style>
