<script lang="ts">
	import { onMount } from 'svelte';
	import { refreshAll } from '$app/navigation';
	import { LARGE_FILE, type ModelFormat } from './formats.ts';
	import { formatSize } from './format.ts';
	import { messages, type Locale } from './i18n.ts';
	import { MeshError, type MeshErrorCode } from './viewer/mesh.ts';
	import type { Viewer } from './viewer/viewer.ts';

	interface Props {
		locale: Locale;
		model: {
			id: number;
			name: string;
			format: ModelFormat;
			size: number;
			checksum: string;
			preview: boolean;
			dimensions: number[] | null;
		};
		/** Whether what is found out about the model may be stored for everyone */
		mayEdit: boolean;
	}

	let { locale, model, mayEdit }: Props = $props();
	const t = $derived(messages[locale]);

	let phase = $state<'idle' | 'loading' | 'converting' | 'ready' | 'failed'>('idle');
	let progress = $state({ loaded: 0, total: 1 });
	let problem = $state<MeshErrorCode | 'noWebGl'>();
	let canvas: HTMLCanvasElement;
	let viewer: Viewer | undefined;
	const stopping = new AbortController();

	async function open() {
		phase = 'loading';
		problem = undefined;
		const { id, format, checksum, preview, dimensions } = model;
		try {
			const [{ loadMesh }, { Viewer }, { saveFindings }] = await Promise.all([
				import('./viewer/load.ts'),
				import('./viewer/viewer.ts'),
				import('./viewer/save.ts')
			]).catch((cause) => {
				throw new MeshError('connection', { cause });
			});
			const mesh = await loadMesh(id, format, {
				signal: stopping.signal,
				onProgress(loaded, total) {
					progress = { loaded, total };
					if (loaded === total) phase = 'converting';
				}
			});

			let image: Blob | undefined;
			try {
				if (stopping.signal.aborted) return;
				viewer ??= new Viewer(canvas);
				viewer.resize(canvas.clientWidth, canvas.clientHeight);
				viewer.show(mesh);
				if (mayEdit && !preview) image = await viewer.preview();
				phase = 'ready';
			} catch (error) {
				console.warn(error);
				problem = 'noWebGl';
				phase = 'failed';
			}
			if (stopping.signal.aborted || !mayEdit || (dimensions && !image)) return;
			// The model is visible already, so a failure can wait for the next visit
			await saveFindings(checksum, mesh, image).then(refreshAll, console.warn);
		} catch (error) {
			if (stopping.signal.aborted) return;
			console.warn(error);
			problem = error instanceof MeshError ? error.code : 'damaged';
			phase = 'failed';
		}
	}

	onMount(() => {
		const observer = new ResizeObserver(() =>
			viewer?.resize(canvas.clientWidth, canvas.clientHeight)
		);
		observer.observe(canvas);
		if (model.size <= LARGE_FILE) void open();
		return () => {
			stopping.abort();
			observer.disconnect();
			viewer?.dispose();
		};
	});
</script>

<div class="viewer">
	<!-- The keys turn and zoom the model like dragging and scrolling do -->
	<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role, a11y_no_noninteractive_tabindex -->
	<canvas
		bind:this={canvas}
		class={{ ready: phase === 'ready' }}
		role="application"
		aria-label={t.viewerLabel(model.name)}
		tabindex={phase === 'ready' ? 0 : undefined}
		onkeydown={(event) => {
			if (event.ctrlKey || event.metaKey || event.altKey) return;
			if (viewer?.handleKey(event.key)) event.preventDefault();
		}}
	></canvas>

	{#if phase !== 'ready'}
		<div class="overlay">
			{#if model.preview}
				<img src="/previews/{model.checksum}" alt="" />
			{/if}
			<div class="message" role="status">
				{#if phase === 'idle'}
					{#if model.size > LARGE_FILE}
						<p>{t.largeFile(formatSize(model.size, locale))}</p>
						<button type="button" class="primary" onclick={open}>{t.open3d}</button>
					{/if}
					<noscript>{t.viewerNeedsScript}</noscript>
				{:else if phase === 'loading'}
					<p>{t.loadingModel}</p>
					<progress max={progress.total} value={progress.loaded} aria-label={t.loadingModel}
					></progress>
				{:else if phase === 'converting'}
					<p>{t.convertingModel}</p>
					<progress aria-label={t.convertingModel}></progress>
				{:else if problem}
					<p class="problem">{t.viewerErrors[problem]}</p>
					{#if problem === 'connection'}
						<button type="button" onclick={open}>{t.tryAgain}</button>
					{/if}
				{/if}
			</div>
		</div>
	{:else}
		<button type="button" class="reset" onclick={() => viewer?.reset()}>{t.resetView}</button>
	{/if}
</div>

<style>
	.viewer {
		position: relative;
		/* Leaves room beside the view for scrolling the page on phones */
		height: min(70vh, 40rem, 110vw);
		min-height: 18rem;
		border: 1px solid var(--border);
		border-radius: 0.375rem;
		background: var(--surface);
	}

	canvas {
		display: block;
		width: 100%;
		height: 100%;
		border-radius: inherit;
		visibility: hidden;
	}

	canvas.ready {
		visibility: visible;
		cursor: grab;
	}

	canvas.ready:active {
		cursor: grabbing;
	}

	.overlay {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1rem;
		padding: 1rem;
		text-align: center;
	}

	img {
		min-height: 0;
		max-width: 100%;
		object-fit: contain;
	}

	p {
		margin: 0 0 0.5rem;
	}

	progress {
		width: min(20rem, 100%);
		accent-color: var(--accent);
	}

	.problem {
		color: var(--danger);
	}

	.reset {
		position: absolute;
		right: 0.5rem;
		bottom: 0.5rem;
		background: var(--surface);
	}
</style>
