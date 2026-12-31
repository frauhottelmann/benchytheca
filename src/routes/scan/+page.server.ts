import { redirect } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import { returnPath } from '#lib/server/return-path.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => redirect(303, '/');

export const actions: Actions = {
	default: async ({ request, url }) => {
		const form = await request.formData();
		app().scanner.request();
		redirect(303, returnPath(form.get('next'), url));
	}
};
