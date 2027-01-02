/** Checks all boxes with this name, or none if all are checked already. */
export function toggleAll(form: HTMLElement, name: string): void {
	const boxes = [...form.querySelectorAll<HTMLInputElement>(`input[name=${name}]`)];
	const checked = !boxes.every((box) => box.checked);
	for (const box of boxes) box.checked = checked;
}
