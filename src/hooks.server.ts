import { error, redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { dev } from '$app/env';
import { isLocale, LOCALE_COOKIE, pickLocale } from '#lib/i18n.ts';
import { app, startApp, stopApp } from '#lib/server/app.ts';
import { SESSION_COOKIE } from '#lib/server/auth.ts';
import { ConfigError, readConfig } from '#lib/server/config.ts';

/** Far more than any form or preview image of the app needs. Uploads have their own limit. */
const MAX_BODY_BYTES = 1024 * 1024;

const UPLOAD_ROUTE = '/upload/[...path]';

const PUBLIC_ROUTES = new Set(['/login', '/healthz', '/language', '/licenses']);

export const init: ServerInit = () => {
	try {
		startApp(readConfig(process.env, { requireOrigin: !dev }));
		// Emitted by the Node adapter once all requests are finished
		process.once('sveltekit:shutdown' as never, stopApp);
	} catch (cause) {
		if (!(cause instanceof ConfigError)) throw cause;
		console.error(`Startup aborted: ${cause.message}`);
		process.exit(1);
	}
};

export const handle: Handle = async ({ event, resolve }) => {
	const chosen = event.cookies.get(LOCALE_COOKIE);
	event.locals.chosenLocale = isLocale(chosen) ? chosen : null;
	event.locals.locale =
		event.locals.chosenLocale ?? pickLocale(event.request.headers.get('accept-language'));
	event.locals.authenticated = app().auth.isValidSession(event.cookies.get(SESSION_COOKIE));

	if (!event.locals.authenticated && !PUBLIC_ROUTES.has(event.route.id ?? '')) {
		redirect(303, '/login');
	}

	if (event.request.body && event.route.id !== UPLOAD_ROUTE) {
		// Node makes sure that the body is not longer than announced
		const length = event.request.headers.get('content-length');
		if (length === null) error(411);
		if (Number(length) > MAX_BODY_BYTES) error(413);
	}

	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%app.locale%', event.locals.locale)
	});
	response.headers.append('Vary', 'Accept-Language, Cookie');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'same-origin');
	return response;
};
