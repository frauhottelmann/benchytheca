import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, url }) => ({
	origin: url.origin,
	authenticated: locals.authenticated,
	locale: locals.locale,
	chosenLocale: locals.chosenLocale
});
