import { redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { dev } from '$app/env';
import { isLocale, LOCALE_COOKIE, pickLocale } from '#lib/i18n.ts';
import { app, startApp, stopApp } from '#lib/server/app.ts';
import { SESSION_COOKIE } from '#lib/server/auth.ts';
import { ConfigError, readConfig } from '#lib/server/config.ts';

const PUBLIC_ROUTES = new Set(['/login', '/healthz', '/language']);

export const init: ServerInit = () => {
	try {
		startApp(readConfig(process.env, { requireOrigin: !dev }));
		// Emitted by the Node adapter once all requests are finished
		process.once('sveltekit:shutdown' as never, stopApp);
	} catch (error) {
		if (!(error instanceof ConfigError)) throw error;
		console.error(`Startup aborted: ${error.message}`);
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

	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%app.locale%', event.locals.locale)
	});
	response.headers.append('Vary', 'Accept-Language, Cookie');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'same-origin');
	return response;
};
