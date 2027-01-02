import { app } from '#lib/server/app.ts';
import { twoFactorState } from '#lib/server/two-factor.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const { enabled, recoveryCodesLeft } = twoFactorState(app().db, locals.user!.id);
	return {
		twoFactor: enabled,
		recoveryCodesLeft,
		passwordChanged: url.searchParams.has('changed')
	};
};
