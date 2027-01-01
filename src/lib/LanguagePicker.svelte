<script lang="ts">
	import { page } from '$app/state';
	import { messages, type Locale } from './i18n.ts';

	let { locale, chosen }: { locale: Locale; chosen: Locale | null } = $props();
	const t = $derived(messages[locale]);
	const options = $derived([
		{ value: '', label: t.automatic, lang: locale },
		{ value: 'de', label: 'Deutsch', lang: 'de' },
		{ value: 'en', label: 'English', lang: 'en' }
	]);
</script>

<!-- Submits without enhance(): the full page load also updates the lang attribute of the document -->
<form method="POST" action="/language" aria-label={t.language}>
	<input type="hidden" name="next" value={page.url.pathname + page.url.search} />
	{#each options as { value, label, lang } (value)}
		<button name="locale" {value} {lang} aria-pressed={value === (chosen ?? '')}>{label}</button>
	{/each}
</form>

<style>
	form {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.25rem;
	}

	button {
		border-color: transparent;
		color: var(--muted);
	}

	button[aria-pressed='true'] {
		border-color: var(--border);
		color: var(--text);
		font-weight: 600;
	}
</style>
