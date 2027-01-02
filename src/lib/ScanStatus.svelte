<script lang="ts">
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import { formatAgo } from './format.ts';
	import { messages, type Locale } from './i18n.ts';

	interface Props {
		locale: Locale;
		mayScan: boolean;
		scan: {
			running: boolean;
			progress?: { done: number; total: number };
			last?: {
				secondsAgo: number;
				error: keyof (typeof messages)['en']['scanErrors'] | null;
				unreadable: number;
				unsettled: number;
			};
		};
	}

	let { locale, mayScan, scan }: Props = $props();
	const t = $derived(messages[locale]);

	$effect(() => {
		// New data starts the interval anew. It only repeats when a refresh has failed or is slow.
		if (!scan.running) return;
		const timer = setInterval(refreshAll, 1500);
		return () => clearInterval(timer);
	});
</script>

<section>
	<p>
		{#if scan.running}
			{scan.progress ? t.scanProgress(scan.progress.done, scan.progress.total) : t.scanStarting}
		{:else if scan.last}
			{t.lastScan(formatAgo(scan.last.secondsAgo, locale))}
		{/if}
	</p>
	{#if mayScan}
		<form method="POST" action="/scan" {@attach enhance()}>
			<input type="hidden" name="next" value={page.url.pathname} />
			<button disabled={scan.running}>{t.scanNow}</button>
		</form>
	{/if}
</section>

{#if !scan.running && scan.last}
	{#if scan.last.error}
		<p class="problem" role="alert">{t.scanErrors[scan.last.error]}</p>
	{/if}
	{#if scan.last.unreadable}
		<p class="problem">{t.unreadable(scan.last.unreadable)}</p>
	{/if}
	{#if scan.last.unsettled}
		<p>{t.unsettled(scan.last.unsettled)}</p>
	{/if}
{/if}

<style>
	section {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	p {
		margin: 0;
		color: var(--muted);
	}

	.problem {
		color: var(--danger);
	}
</style>
