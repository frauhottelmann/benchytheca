import { redirect } from '@sveltejs/kit';
import { isLocale, LOCALE_COOKIE } from '#lib/i18n.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => redirect(303, '/');

export const actions: Actions = {
	default: async ({ request, cookies, url }) => {
		const form = await request.formData();
		const locale = form.get('locale');
		if (isLocale(locale)) {
			cookies.set(LOCALE_COOKIE, locale, {
				path: '/',
				sameSite: 'lax',
				secure: url.protocol === 'https:',
				maxAge: 365 * 24 * 60 * 60
			});
		} else {
			cookies.delete(LOCALE_COOKIE, { path: '/' });
		}
		redirect(303, returnPath(form.get('next'), url));
	}
};

/** Only paths within the app, so that the form cannot be used to redirect elsewhere. */
function returnPath(next: FormDataEntryValue | null, base: URL): string {
	if (typeof next !== 'string' || !URL.canParse(next, base)) return '/';
	const target = new URL(next, base);
	// A pathname such as //example.com would be read as another host
	if (target.origin !== base.origin || target.pathname.startsWith('//')) return '/';
	return target.pathname + target.search;
}
