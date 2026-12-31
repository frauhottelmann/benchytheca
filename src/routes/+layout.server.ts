import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({
	authenticated: locals.authenticated,
	locale: locals.locale,
	chosenLocale: locals.chosenLocale
});
