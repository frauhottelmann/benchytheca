import { fail, redirect } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import { SESSION_COOKIE, SESSION_SECONDS } from '#lib/server/auth.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.authenticated) redirect(303, '/');
};

export const actions: Actions = {
	default: async ({ request, cookies, url, getClientAddress }) => {
		const { auth, loginLimiter } = app();
		const address = getClientAddress();
		if (loginLimiter.isBlocked(address)) {
			return fail(429, { message: 'Zu viele Fehlversuche. Bitte warte eine Viertelstunde.' });
		}

		const password = (await request.formData()).get('password');
		if (typeof password !== 'string' || !auth.checkPassword(password)) {
			loginLimiter.recordFailure(address);
			return fail(400, { message: 'Das Passwort stimmt nicht.' });
		}

		loginLimiter.reset(address);
		cookies.set(SESSION_COOKIE, auth.createSession(), {
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			// Browsers drop Secure cookies on plain http, which is how the app runs in a home network
			secure: url.protocol === 'https:',
			maxAge: SESSION_SECONDS
		});
		redirect(303, '/');
	}
};
