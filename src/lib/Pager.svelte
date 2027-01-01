<script lang="ts">
	import { messages, type Locale } from './i18n.ts';

	interface Props {
		locale: Locale;
		page: number;
		pages: number;
		href: (page: number) => string;
	}

	let { locale, page, pages, href }: Props = $props();
	const t = $derived(messages[locale]);
</script>

{#if pages > 1}
	<nav aria-label={t.pages}>
		{#if page > 1}
			<a rel="prev" href={href(page - 1)}>{t.previousPage}</a>
		{/if}
		<span>{t.pageOf(page, pages)}</span>
		{#if page < pages}
			<a rel="next" href={href(page + 1)}>{t.nextPage}</a>
		{/if}
	</nav>
{/if}

<style>
	nav {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.25rem 1rem;
	}

	a {
		padding: 0.5rem;
		color: var(--accent);
	}
</style>
