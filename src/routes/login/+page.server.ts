import { fail, redirect } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import { CODE_COOKIE, CODE_SECONDS } from '#lib/server/auth.ts';
import { cookieOptions, startSession } from '#lib/server/session-cookie.ts';
import { isFirstStart } from '#lib/server/users.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.user) redirect(303, '/');
	return { firstStart: isFirstStart(app().db) };
};

export const actions: Actions = {
	default: async ({ request, cookies, url, getClientAddress }) => {
		const form = await request.formData();
		const name = String(form.get('name') ?? '');
		const password = String(form.get('password') ?? '');
		const result = await app().auth.signIn(name, password, getClientAddress());
		if (typeof result === 'string') {
			return fail(result === 'tooManyAttempts' ? 429 : 400, { error: result, name });
		}
		if ('codeToken' in result) {
			cookies.set(CODE_COOKIE, result.codeToken, {
				...cookieOptions(url),
				path: '/login',
				maxAge: CODE_SECONDS
			});
			redirect(303, '/login/code');
		}
		startSession(cookies, url, result.token);
		redirect(303, '/');
	}
};
