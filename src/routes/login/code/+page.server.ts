import { fail, redirect } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import { CODE_COOKIE } from '#lib/server/auth.ts';
import { startSession } from '#lib/server/session-cookie.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, cookies }) => {
	if (locals.user) redirect(303, '/');
	return { waiting: app().auth.isWaiting(cookies.get(CODE_COOKIE)) };
};

export const actions: Actions = {
	default: async ({ request, cookies, url }) => {
		const code = String((await request.formData()).get('code') ?? '');
		const result = app().auth.signInWithCode(cookies.get(CODE_COOKIE), code);
		if (typeof result === 'string') {
			return fail(result === 'tooManyAttempts' ? 429 : 400, { error: result });
		}
		cookies.delete(CODE_COOKIE, { path: '/login' });
		startSession(cookies, url, result.token);
		redirect(303, '/');
	}
};
