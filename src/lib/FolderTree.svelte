<script lang="ts">
	import { folderHref } from './paths.ts';
	import type { TreeNode } from './server/library/browse.ts';
	import Self from './FolderTree.svelte';

	let { nodes, current }: { nodes: TreeNode[]; current: string } = $props();
</script>

<ul>
	{#each nodes as { path, name, children } (path)}
		<li>
			<a href={folderHref(path)} aria-current={path === current ? 'page' : undefined}>{name}</a>
			{#if children.length}
				<Self nodes={children} {current} />
			{/if}
		</li>
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li > :global(ul) {
		margin-left: 0.75rem;
		border-left: 1px solid var(--border);
		padding-left: 0.25rem;
	}

	a {
		display: block;
		padding: 0.25rem 0.5rem;
		border-radius: 0.25rem;
		color: inherit;
		overflow-wrap: anywhere;
		text-decoration: none;
	}

	a:hover {
		text-decoration: underline;
	}

	a[aria-current] {
		background: var(--surface);
		color: var(--accent);
		font-weight: 600;
	}
</style>
