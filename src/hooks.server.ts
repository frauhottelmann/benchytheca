import { redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { dev } from '$app/env';
import { pickLocale } from '#lib/i18n.ts';
import { app, startApp } from '#lib/server/app.ts';
import { SESSION_COOKIE } from '#lib/server/auth.ts';
import { ConfigError, readConfig } from '#lib/server/config.ts';

const PUBLIC_ROUTES = new Set(['/login', '/healthz']);

export const init: ServerInit = () => {
	try {
		startApp(readConfig(process.env, { requireOrigin: !dev }));
	} catch (error) {
		if (!(error instanceof ConfigError)) throw error;
		console.error(`Start abgebrochen: ${error.message}`);
		process.exit(1);
	}
};

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.locale = pickLocale(event.request.headers.get('accept-language'));
	event.locals.authenticated = app().auth.isValidSession(event.cookies.get(SESSION_COOKIE));

	if (!event.locals.authenticated && !PUBLIC_ROUTES.has(event.route.id ?? '')) {
		redirect(303, '/login');
	}

	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%app.locale%', event.locals.locale)
	});
	response.headers.append('Vary', 'Accept-Language');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'same-origin');
	return response;
};
