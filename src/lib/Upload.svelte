<script lang="ts">
	import { onDestroy } from 'svelte';
	import { beforeNavigate, refreshAll } from '$app/navigation';
	import { formatSize } from './format.ts';
	import { messages, type Locale, type UploadErrorCode } from './i18n.ts';
	import { folderHref, nameOf, parentOf, uploadHref } from './paths.ts';

	interface Problem {
		error: UploadErrorCode;
		suggestion?: string;
		copies?: string[];
	}

	interface Item {
		id: number;
		file: File;
		folder: string;
		name: string;
		keepCopy: boolean;
		state: 'waiting' | 'running' | 'done' | 'failed';
		sent: number;
		problem?: Problem;
	}

	let { locale, folder }: { locale: Locale; folder: string } = $props();
	const t = $derived(messages[locale]);

	let items = $state<Item[]>([]);
	let dragging = $state(false);
	let picker: HTMLInputElement;
	let nextId = 0;
	let running = false;
	let abort: AbortController | undefined;

	const unfinished = $derived(
		items.some(({ state }) => state === 'waiting' || state === 'running')
	);

	function add(files: Iterable<File>) {
		for (const file of files) {
			items.push({
				id: nextId++,
				file,
				folder,
				name: file.name,
				keepCopy: false,
				state: 'waiting',
				sent: 0
			});
		}
		void work();
	}

	function retry(item: Item, changes: Partial<Item> = {}) {
		Object.assign(item, { state: 'waiting', sent: 0, problem: undefined, ...changes });
		void work();
	}

	function remove(item: Item) {
		if (item.state === 'running') abort?.abort();
		items = items.filter(({ id }) => id !== item.id);
	}

	/** Uploads one file after the other */
	async function work() {
		if (running) return;
		running = true;
		for (let item; (item = items.find(({ state }) => state === 'waiting'));) {
			item.state = 'running';
			abort = new AbortController();
			const problem = await upload(item, abort.signal).catch((): Problem => ({
				error: 'unexpected'
			}));
			if (abort.signal.aborted) {
				// The file may have been complete already
				await refreshAll();
				continue;
			}
			item.problem = problem;
			item.state = problem ? 'failed' : 'done';
			if (!problem) await refreshAll();
		}
		running = false;
	}

	async function upload(item: Item, signal: AbortSignal): Promise<Problem | undefined> {
		const path = item.folder ? `${item.folder}/${item.name}` : item.name;
		const href = `${uploadHref(path)}?size=${item.file.size}`;
		let check;
		try {
			check = await fetch(href, { signal });
		} catch {
			return { error: 'connection' };
		}
		// Every request leads to the login page once the session has ended
		if (check.redirected) return { error: 'signedOut' };
		if (check.status !== 204) {
			const problem = await check.json();
			return problem.error ? problem : { error: 'unexpected' };
		}

		return new Promise((resolve) => {
			// fetch() cannot report the progress of an upload
			const request = new XMLHttpRequest();
			request.open('PUT', item.keepCopy ? `${href}&copy` : href);
			request.setRequestHeader('Content-Type', 'application/octet-stream');
			request.responseType = 'json';
			request.upload.onprogress = ({ loaded }) => (item.sent = loaded);
			request.onload = () => {
				if (request.status === 201) resolve(undefined);
				else resolve(request.response?.error ? request.response : { error: 'unexpected' });
			};
			request.onerror = () => resolve({ error: 'connection' });
			request.onabort = () => resolve(undefined);
			signal.addEventListener('abort', () => request.abort());
			request.send(item.file);
		});
	}

	const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;

	function drop(event: DragEvent) {
		dragging = false;
		if (!hasFiles(event)) return;
		// Otherwise the browser would open the file
		event.preventDefault();
		add(event.dataTransfer!.files);
	}

	beforeNavigate((navigation) => {
		// Makes the browser ask before closing the page
		if (unfinished && navigation.type === 'leave') navigation.cancel();
	});

	onDestroy(() => {
		items = [];
		abort?.abort();
	});
</script>

<svelte:window
	ondragover={(event) => {
		if (!hasFiles(event)) return;
		event.preventDefault();
		dragging = true;
	}}
	ondragleave={(event) => {
		if (!event.relatedTarget) dragging = false;
	}}
	ondrop={drop}
/>

<div class={['drop', { dragging }]}>
	<button type="button" class="primary" onclick={() => picker.click()}>{t.upload}</button>
	<span>{t.uploadHint}</span>
	<input
		bind:this={picker}
		type="file"
		multiple
		hidden
		aria-label={t.upload}
		onchange={() => {
			add(picker.files ?? []);
			// So that the same file can be picked again
			picker.value = '';
		}}
	/>
	<noscript>{t.uploadNeedsScript}</noscript>
</div>

{#if items.length}
	<section aria-label={t.uploads}>
		<ul>
			{#each items as item (item.id)}
				<li>
					<div class="title">
						<span>
							{item.name}
							<small>
								{formatSize(item.file.size, locale)}
								{#if item.folder !== folder}
									· <a href={folderHref(item.folder)}>{nameOf(item.folder) || t.models}</a>
								{/if}
							</small>
						</span>
						<button
							type="button"
							aria-label="{item.state === 'running' || item.state === 'waiting'
								? t.cancel
								: t.dismiss}: {item.name}"
							onclick={() => remove(item)}
						>
							{item.state === 'running' || item.state === 'waiting' ? t.cancel : t.dismiss}
						</button>
					</div>

					{#if item.state === 'running'}
						<progress max={item.file.size} value={item.sent} aria-label={item.name}></progress>
					{/if}
					<div role="status">
						{#if item.state === 'waiting'}
							{t.uploadWaiting}
						{:else if item.state === 'running'}
							{item.sent < item.file.size ? t.uploadRunning : t.uploadChecking}
						{:else if item.state === 'done'}
							{t.uploadDone}
						{:else if item.problem}
							<span class="problem">
								{t.addErrors[item.problem.error] ?? t.addErrors.unexpected}
							</span>
							{#each item.problem.copies ?? [] as copy (copy)}
								<a class="copy" href={folderHref(parentOf(copy))}>{copy}</a>
							{/each}
						{/if}
					</div>

					{#if item.problem?.suggestion}
						<form
							onsubmit={(event) => {
								event.preventDefault();
								const name = String(new FormData(event.currentTarget).get('name'));
								retry(item, { name });
							}}
						>
							<input name="name" value={item.problem.suggestion} aria-label={t.newName} required />
							<button>{t.uploadRenamed}</button>
						</form>
					{:else if item.problem?.copies}
						<button type="button" onclick={() => retry(item, { keepCopy: true })}>
							{t.uploadAnyway}
						</button>
					{:else if item.state === 'failed' && item.problem?.error !== 'format'}
						<button type="button" onclick={() => retry(item)}>{t.tryAgain}</button>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.drop {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
		padding: 0.75rem;
		border: 2px dashed var(--border);
		border-radius: 0.375rem;
		color: var(--muted);
	}

	@media (scripting: none) {
		.drop button,
		.drop span {
			display: none;
		}
	}

	.dragging {
		border-color: var(--accent);
		background: var(--surface);
	}

	ul {
		display: grid;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		justify-items: start;
		gap: 0.5rem;
		padding: 0.75rem;
		border: 1px solid var(--border);
		border-radius: 0.375rem;
		background: var(--surface);
	}

	.title {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: 1rem;
		width: 100%;
		overflow-wrap: anywhere;
	}

	.title button {
		flex: none;
	}

	small {
		color: var(--muted);
	}

	a {
		color: var(--accent);
	}

	progress {
		width: 100%;
		accent-color: var(--accent);
	}

	.problem {
		color: var(--danger);
	}

	.copy {
		display: block;
		overflow-wrap: anywhere;
	}

	form {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		width: 100%;
	}

	form input {
		flex: 1 1 12rem;
	}
</style>
