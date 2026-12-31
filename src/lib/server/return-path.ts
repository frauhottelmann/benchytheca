/** Only paths within the app, so that the form cannot be used to redirect elsewhere. */
export function returnPath(next: FormDataEntryValue | null, base: URL): string {
	if (typeof next !== 'string' || !URL.canParse(next, base)) return '/';
	const target = new URL(next, base);
	// A pathname such as //example.com would be read as another host
	if (target.origin !== base.origin || target.pathname.startsWith('//')) return '/';
	return target.pathname + target.search;
}
