import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { encode } from 'uqr';
import { app } from '#lib/server/app.ts';
import { totpUri } from '#lib/server/totp.ts';
import {
	confirmTwoFactor,
	disableTwoFactor,
	renewRecoveryCodes,
	startTwoFactor,
	twoFactorState
} from '#lib/server/two-factor.ts';
import type { Actions, PageServerLoad } from './$types';

/** The modules of a QR code as the path of an SVG image */
function qrCode(text: string): { size: number; path: string } {
	const { size, data } = encode(text, { ecc: 'M', border: 4 });
	const dark = data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')));
	return { size, path: dark.join('') };
}

export const load: PageServerLoad = ({ locals, url, setHeaders }) => {
	// Contains the secret during the setup
	setHeaders({ 'Cache-Control': 'private, no-store' });
	const { id, name } = locals.user!;
	const { secret, ...state } = twoFactorState(app().db, id);
	if (!secret) return { ...state, setup: null };
	const uri = totpUri(secret, name, url.hostname);
	return {
		...state,
		setup: { uri, qr: qrCode(uri), key: secret.replace(/(.{4})(?=.)/g, '$1 ') }
	};
};

async function checkPassword({ request, locals }: RequestEvent) {
	const password = String((await request.formData()).get('password') ?? '');
	return app().auth.confirmPassword(locals.user!.id, password);
}

export const actions: Actions = {
	start: async (event) => {
		const error = await checkPassword(event);
		if (error) return fail(400, { error });
		startTwoFactor(app().db, event.locals.user!.id);
		redirect(303, '/account/two-factor');
	},
	confirm: async ({ request, locals }) => {
		const code = String((await request.formData()).get('code') ?? '');
		const codes = confirmTwoFactor(app().db, locals.user!.id, code);
		return codes ? { codes } : fail(400, { error: 'wrongCode' as const });
	},
	renew: async (event) => {
		const error = await checkPassword(event);
		if (error) return fail(400, { error });
		const { enabled } = twoFactorState(app().db, event.locals.user!.id);
		if (!enabled) redirect(303, '/account/two-factor');
		return { codes: renewRecoveryCodes(app().db, event.locals.user!.id) };
	},
	disable: async (event) => {
		const error = await checkPassword(event);
		if (error) return fail(400, { error });
		disableTwoFactor(app().db, event.locals.user!.id);
		redirect(303, '/account/two-factor');
	}
};
