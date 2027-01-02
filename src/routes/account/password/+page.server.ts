import { fail, redirect } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import { SESSION_COOKIE } from '#lib/server/auth.ts';
import { changePassword, UserError } from '#lib/server/users.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => ({
	mustChange: locals.user!.mustChangePassword
});

export const actions: Actions = {
	default: async ({ request, locals, cookies }) => {
		const { id, mustChangePassword } = locals.user!;
		const form = await request.formData();
		const read = (name: string) => String(form.get(name) ?? '');

		if (read('password') !== read('repeated')) {
			return fail(400, { accountError: 'repeatedWrong' as const });
		}
		// Whoever has to change it has only just entered the current one
		if (!mustChangePassword) {
			const accountError = await app().auth.confirmPassword(id, read('current'));
			if (accountError) return fail(400, { accountError });
		}
		try {
			await changePassword(app().db, id, read('password'), cookies.get(SESSION_COOKIE));
		} catch (error) {
			if (!(error instanceof UserError)) throw error;
			return fail(400, { userError: error.code });
		}
		redirect(303, mustChangePassword ? '/' : '/account?changed');
	}
};
