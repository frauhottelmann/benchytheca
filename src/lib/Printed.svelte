<script lang="ts">
	import { enhance } from '$app/forms';
	import { messages, type Locale } from './i18n.ts';

	interface Props {
		locale: Locale;
		/** Of the model */
		id: number;
		/** Undefined if the user has not printed it. The date may not be known. */
		print: { date: string | null } | undefined;
		/** As the server sees it. The browser may be in another time zone. */
		today: string;
	}

	let { locale, id, print, today }: Props = $props();
	const t = $derived(messages[locale]);

	/** Ticking is enough to save. The date can be changed afterwards. */
	function toggle({ currentTarget }: Event & { currentTarget: HTMLInputElement }) {
		const form = currentTarget.form!;
		if (currentTarget.checked && !print) {
			const date = form.elements.namedItem('date') as HTMLInputElement;
			const now = new Date();
			const two = (value: number) => String(value).padStart(2, '0');
			date.value = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
		}
		form.requestSubmit();
	}
</script>

{#key JSON.stringify([id, print])}
	<form method="POST" action="?/savePrinted" {@attach enhance()}>
		<label class="printed">
			<input type="checkbox" name="printed" checked={print !== undefined} onchange={toggle} />
			{t.printed}
		</label>
		<label class="detail">
			{t.printDate}
			<input
				type="date"
				name="date"
				value={print ? print.date : today}
				aria-describedby="printed-hint"
			/>
		</label>
		<button class="detail">{t.setDate}</button>
		<small id="printed-hint" class="detail">{t.printHint}</small>
	</form>
{/key}

<style>
	form,
	label {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
	}

	label {
		gap: 0.75rem;
	}

	input[type='checkbox'] {
		flex: none;
		width: 1.5rem;
		min-height: 1.5rem;
		margin: 0;
		accent-color: var(--accent);
	}

	input[type='date'] {
		width: auto;
	}

	small {
		color: var(--muted);
	}

	/* Without scripts, the button is needed to take the mark away as well */
	@media not (scripting: none) {
		form:not(:has(:checked)) .detail {
			display: none;
		}
	}
</style>
