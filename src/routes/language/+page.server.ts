import { redirect } from '@sveltejs/kit';
import { isLocale, LOCALE_COOKIE } from '#lib/i18n.ts';
import { returnPath } from '#lib/server/return-path.ts';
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
