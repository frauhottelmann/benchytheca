<script lang="ts">
	import { messages, type Locale } from './i18n.ts';
	import { folderHref, nameOf, withAncestors } from './paths.ts';

	/** Shows the way to this folder, including the folder itself */
	let { locale, folder }: { locale: Locale; folder: string } = $props();
</script>

<nav aria-label="Breadcrumb">
	<ol>
		{#each withAncestors(folder) as path (path)}
			<li><a href={folderHref(path)}>{nameOf(path) || messages[locale].models}</a></li>
		{/each}
	</ol>
</nav>

<style>
	ol {
		display: flex;
		flex-wrap: wrap;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		display: inline-block;
		padding: 0.25rem 0;
		color: var(--accent);
	}

	li::after {
		content: '/';
		/* Not read out, where alternative text is supported */
		content: '/' / '';
		margin: 0 0.5rem;
		color: var(--muted);
	}
</style>
