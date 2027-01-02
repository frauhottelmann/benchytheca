import { error, fail, redirect } from '@sveltejs/kit';
import { isRole } from '#lib/roles.ts';
import { app } from '#lib/server/app.ts';
import { SESSION_COOKIE } from '#lib/server/auth.ts';
import { disableTwoFactor } from '#lib/server/two-factor.ts';
import {
	createUser,
	listUsers,
	removeUser,
	resetPassword,
	updateUser,
	UserError
} from '#lib/server/users.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => ({
	users: listUsers(app().db).map((user) => ({ ...user, self: user.id === locals.user!.id }))
});

/** The user the form is about, 0 for a new one */
async function read(request: Request) {
	const form = await request.formData();
	const id = Number(form.get('id') ?? 0);
	const user = listUsers(app().db).find((user) => user.id === id);
	return { form, id, user, name: String(form.get('name') ?? ''), role: form.get('role') };
}

/** Explains a refusal next to the form it belongs to. */
function refuse(cause: unknown, id: number, name = '') {
	if (!(cause instanceof UserError)) throw cause;
	return fail(400, { problem: { id, code: cause.code, name } });
}

export const actions: Actions = {
	create: async ({ request }) => {
		const { name, role } = await read(request);
		if (!isRole(role)) error(400);
		try {
			return { created: { name: name.trim(), password: await createUser(app().db, name, role) } };
		} catch (cause) {
			return refuse(cause, 0, name);
		}
	},
	update: async ({ request, cookies }) => {
		const { user, name, role } = await read(request);
		if (!user) error(404);
		if (!isRole(role)) error(400);
		try {
			updateUser(app().db, user.id, { name, role }, cookies.get(SESSION_COOKIE));
		} catch (cause) {
			return refuse(cause, user.id);
		}
		redirect(303, '/users');
	},
	// For oneself, these three are on the account page, which asks for the password, or not possible
	resetPassword: async ({ request, locals }) => {
		const { user } = await read(request);
		if (!user || user.id === locals.user!.id) error(400);
		return { created: { name: user.name, password: await resetPassword(app().db, user.id) } };
	},
	resetTwoFactor: async ({ request, locals }) => {
		const { user } = await read(request);
		if (!user || user.id === locals.user!.id) error(400);
		disableTwoFactor(app().db, user.id);
		redirect(303, '/users');
	},
	remove: async ({ request, locals }) => {
		const { user, form } = await read(request);
		if (!user || user.id === locals.user!.id || !form.has('confirmed')) error(400);
		try {
			removeUser(app().db, user.id);
		} catch (cause) {
			return refuse(cause, user.id);
		}
		redirect(303, '/users');
	}
};
