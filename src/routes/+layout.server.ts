import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, url }) => ({
	origin: url.origin,
	user: locals.user && { name: locals.user.name, role: locals.user.role },
	locale: locals.locale,
	chosenLocale: locals.chosenLocale
});
