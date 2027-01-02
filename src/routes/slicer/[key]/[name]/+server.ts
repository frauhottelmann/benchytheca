import { messages } from '#lib/i18n.ts';
import { app } from '#lib/server/app.ts';
import { sendModel } from '#lib/server/library/download.ts';
import type { RequestHandler } from './$types';

/** For slicers, which are not signed in. The key in the address is the permission. */
export const GET: RequestHandler = async ({ params, request, locals }) => {
	const id = app().slicerLinks.find(params.key);
	const response = id === undefined ? undefined : await sendModel(app(), id, request);
	// The slicer shows this text to the user
	return response ?? new Response(messages[locals.locale].slicerLinkInvalid, { status: 404 });
};
