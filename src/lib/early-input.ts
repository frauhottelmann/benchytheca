/**
 * What was typed or ticked before the scripts of the page have started, for example by a password
 * manager. Svelte then sets the fields to what the server has sent. To be called before that. The
 * returned function brings the input back.
 */
export function keepEarlyInput(): () => void {
	const texts = new Map<HTMLInputElement | HTMLTextAreaElement, string>();
	const boxes = new Map<HTMLInputElement, boolean>();
	for (const field of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
		'input, textarea'
	)) {
		if (field instanceof HTMLInputElement && /^(checkbox|radio)$/.test(field.type)) {
			if (field.checked !== field.defaultChecked) boxes.set(field, field.checked);
		} else if (field.type !== 'file' && field.value !== field.defaultValue) {
			texts.set(field, field.value);
		}
	}
	return () => {
		for (const [field, value] of texts) {
			if (field.value === value) continue;
			field.value = value;
			field.dispatchEvent(new Event('input', { bubbles: true }));
		}
		for (const [field, checked] of boxes) field.checked = checked;
	};
}
