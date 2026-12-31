<script lang="ts">
	import { enhance } from '$app/forms';
	import { messages, type Locale, type MetadataErrorCode } from './i18n.ts';

	interface Props {
		locale: Locale;
		model: {
			name: string;
			title: string | null;
			notes: string;
			source: string;
			license: string;
			tags: string[];
		};
		knownTags: string[];
		/** What was entered before, if it could not be saved */
		rejected?: {
			problem: MetadataErrorCode;
			values: { title: string; notes: string; source: string; license: string; tags: string };
		} | null;
	}

	let { locale, model, knownTags, rejected }: Props = $props();
	const t = $derived(messages[locale]);
	const values = $derived(
		rejected?.values ?? { ...model, title: model.title ?? '', tags: model.tags.join(', ') }
	);

	const LICENSES = [
		'CC0',
		'CC BY 4.0',
		'CC BY-SA 4.0',
		'CC BY-NC 4.0',
		'CC BY-NC-SA 4.0',
		'CC BY-ND 4.0',
		'CC BY-NC-ND 4.0'
	];

	// A refresh of the page only replaces what is being typed if the stored tags have changed
	const storedTags = $derived(values.tags);
	let tags = $derived(storedTags);
	const chosen = $derived(new Set(split(tags).map((name) => name.toLowerCase())));
	const suggestions = $derived(
		knownTags.filter((name) => !chosen.has(name.toLowerCase())).slice(0, 30)
	);

	function split(text: string): string[] {
		return text
			.split(',')
			.map((name) => name.trim())
			.filter(Boolean);
	}
</script>

<form method="POST" action="?/save" {@attach enhance()}>
	{#if rejected}
		<p role="alert">{t.metadataErrors[rejected.problem]}</p>
	{/if}
	<label>
		{t.title}
		<input name="title" value={values.title} placeholder={model.name} maxlength="200" />
	</label>
	<label>
		{t.tags}
		<input
			name="tags"
			bind:value={tags}
			aria-describedby="tags-hint"
			autocomplete="off"
			maxlength="2000"
		/>
		<small id="tags-hint">{t.tagsHint}</small>
	</label>
	{#if suggestions.length}
		<div class="suggestions">
			{#each suggestions as name (name)}
				<button type="button" onclick={() => (tags = [...split(tags), name].join(', '))}>
					+ {name}
				</button>
			{/each}
		</div>
	{/if}
	<label>
		{t.source}
		<input
			name="source"
			value={values.source}
			inputmode="url"
			autocomplete="off"
			aria-describedby="source-hint"
			maxlength="2000"
		/>
		<small id="source-hint">{t.sourceHint}</small>
	</label>
	<label>
		{t.license}
		<input name="license" value={values.license} list="licenses" maxlength="200" />
	</label>
	<datalist id="licenses">
		{#each LICENSES as license (license)}
			<option value={license}></option>
		{/each}
	</datalist>
	<label>
		{t.notes}
		<textarea name="notes" rows="6" maxlength="20000" value={values.notes}></textarea>
	</label>
	<button class="primary">{t.save}</button>
</form>

<style>
	form {
		display: grid;
		justify-items: start;
		gap: 1rem;
		max-width: 40rem;
		padding: 0.5rem 0;
	}

	label {
		display: grid;
		gap: 0.25rem;
		width: 100%;
	}

	small {
		color: var(--muted);
	}

	p {
		margin: 0;
		color: var(--danger);
	}

	.suggestions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.suggestions button {
		min-height: 2rem;
		padding: 0 0.75rem;
		border-radius: 1rem;
	}

	@media (scripting: none) {
		.suggestions {
			display: none;
		}
	}
</style>
