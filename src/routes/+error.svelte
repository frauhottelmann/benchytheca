<script lang="ts">
	import { page } from '$app/state';
	import { messages, type Locale } from '#lib/i18n.ts';
	import { FORBIDDEN } from '#lib/roles.ts';

	const t = $derived(messages[(page.data.locale ?? 'en') as Locale]);
	const text = $derived(
		page.status === 404
			? t.notFound
			: page.error?.message === FORBIDDEN
				? t.notAllowed
				: t.somethingWrong
	);
</script>

<svelte:head>
	<title>{page.status} · Benchytheca</title>
</svelte:head>

<main>
	<h1>{text}</h1>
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
