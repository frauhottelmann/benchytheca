<script lang="ts">
	import { onDestroy } from 'svelte';
	import { refreshAll } from '$app/navigation';
	import { messages, type Locale } from './i18n.ts';
	import type { PendingPreview } from './server/library/previews.ts';

	let { locale, count }: { locale: Locale; count: number } = $props();
	const t = $derived(messages[locale]);

	let running = $state(false);
	let done = $state(0);
	let failed = $state(0);
	let total = $state(0);
	let problem = $state(false);
	let stopping: AbortController | undefined;

	async function start() {
		const { signal } = (stopping = new AbortController());
		running = true;
		problem = false;
		done = failed = total = 0;
		let viewer;
		try {
			const [{ loadMesh }, { Viewer }, { saveFindings }] = await Promise.all([
				import('./viewer/load.ts'),
				import('./viewer/viewer.ts'),
				import('./viewer/save.ts')
			]);
			viewer = new Viewer(document.createElement('canvas'));
			const response = await fetch('/previews/missing', { signal });
			const pending: PendingPreview[] = await response.json();
			total = pending.length;
			for (const { id, checksum, format } of pending) {
				let mesh;
				try {
					mesh = await loadMesh(id, format, { signal });
				} catch (error) {
					if (signal.aborted) return;
					console.warn(error);
					failed++;
					continue;
				}
				viewer.show(mesh);
				await saveFindings(checksum, mesh, await viewer.preview());
				done++;
				if (signal.aborted) return;
				await refreshAll();
			}
		} catch (error) {
			if (signal.aborted) return;
			console.warn(error);
			problem = true;
		} finally {
			viewer?.dispose();
			running = false;
		}
	}

	onDestroy(() => stopping?.abort());
</script>

{#if running || count > 0 || failed > 0}
	<section>
		<div role="status">
			{#if running}
				{t.previewsProgress(done + failed, total)}
			{:else if count > 0}
				{t.previewsMissing(count)}
			{/if}
			{#if failed}<span class="problem">{t.previewsFailed(failed)}</span>{/if}
			{#if problem}<span class="problem">{t.previewsStopped}</span>{/if}
		</div>
		{#if running}
			<button type="button" onclick={() => stopping?.abort()}>{t.stop}</button>
		{:else if count > 0}
			<button type="button" class="start" onclick={start}>{t.previewsGenerate}</button>
		{/if}
	</section>
{/if}

<style>
	section {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		color: var(--muted);
	}

	.problem {
		color: var(--danger);
	}

	@media (scripting: none) {
		section {
			display: none;
		}
	}
</style>
