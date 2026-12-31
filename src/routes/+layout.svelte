<script lang="ts">
	import '../app.css';
	import { enhance } from '$app/forms';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if data.authenticated}
	<header>
		<a href="/">Benchytheca</a>
		<form method="POST" action="/logout" {@attach enhance()}>
			<button>Abmelden</button>
		</form>
	</header>
{/if}

{@render children()}

<style>
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.5rem 1rem;
		border-bottom: 1px solid var(--border);
		background: var(--surface);
	}

	a {
		color: inherit;
		font-size: 1.125rem;
		font-weight: 700;
		text-decoration: none;
	}
</style>
