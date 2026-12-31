import { redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { dev } from '$app/env';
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
	event.locals.authenticated = app().auth.isValidSession(event.cookies.get(SESSION_COOKIE));

	if (!event.locals.authenticated && !PUBLIC_ROUTES.has(event.route.id ?? '')) {
		redirect(303, '/login');
	}

	const response = await resolve(event);
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'same-origin');
	return response;
};
