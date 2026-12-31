<script lang="ts">
	import { page } from '$app/state';
	import { messages, type Locale } from '#lib/i18n.ts';

	const t = $derived(messages[(page.data.locale ?? 'en') as Locale]);
</script>

<svelte:head>
	<title>{page.status} · Benchytheca</title>
</svelte:head>

<main>
	<h1>{page.status === 404 ? t.notFound : t.somethingWrong}</h1>
	<a href="/">{t.backToStart}</a>
</main>

<style>
	main {
		padding: 1rem;
	}

	a {
		color: var(--accent);
	}
</style>
