import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { dev } from '$app/env';
import { isLocale, LOCALE_COOKIE, messages, pickLocale } from '#lib/i18n.ts';
import { FORBIDDEN } from '#lib/roles.ts';
import { checkAccess } from '#lib/server/access.ts';
import { app, startApp, stopApp } from '#lib/server/app.ts';
import { SESSION_COOKIE } from '#lib/server/auth.ts';
import { ConfigError, readConfig } from '#lib/server/config.ts';
import errorPage from './error.html?raw';

/** Far more than any form or preview image of the app needs. Uploads have their own limit. */
const MAX_BODY_BYTES = 1024 * 1024;

const UPLOAD_ROUTE = '/upload/[...path]';

export const init: ServerInit = async () => {
	try {
		await startApp(readConfig(process.env, { requireOrigin: !dev }));
		// Emitted by the Node adapter once all requests are finished
		process.once('sveltekit:shutdown' as never, stopApp);
	} catch (cause) {
		if (!(cause instanceof ConfigError)) throw cause;
		console.error(`Startup aborted: ${cause.message}`);
		process.exit(1);
	}
};

/** An error from here would lead to a page in English only, unless the app runs in the browser. */
function refuse({ request, locals, isDataRequest }: RequestEvent): Response {
	const wantsPage = request.headers.get('accept')?.includes('text/html');
	if (isDataRequest || request.method !== 'GET' || !wantsPage) error(403, FORBIDDEN);
	const html = errorPage
		.replace('lang="en"', `lang="${locals.locale}"`)
		.replace('%sveltekit.status%', '403')
		.replace('%sveltekit.error.message%', messages[locals.locale].notAllowed);
	return new Response(html, {
		status: 403,
		headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
	});
}

/**
 * Safari remembers that a document came from a form, even when the address has changed since
 * without loading a new document. Reloading the page then sends the form to the new address, which
 * is not meant for it. The user only wants to see the page again.
 */
function isRepeatedForm({ request, route, url, locals }: RequestEvent): boolean {
	return (
		request.method === 'POST' &&
		request.headers.get('accept')?.includes('text/html') === true &&
		![...url.searchParams.keys()].some((key) => key.startsWith('/')) &&
		route.id !== null &&
		checkAccess('GET', route.id, url.searchParams, locals.user) === 'allowed'
	);
}

export const handle: Handle = async ({ event, resolve }) => {
	const chosen = event.cookies.get(LOCALE_COOKIE);
	event.locals.chosenLocale = isLocale(chosen) ? chosen : null;
	event.locals.locale =
		event.locals.chosenLocale ?? pickLocale(event.request.headers.get('accept-language'));
	event.locals.user = app().auth.userOf(event.cookies.get(SESSION_COOKIE));

	const { request, route, url, locals } = event;
	switch (checkAccess(request.method, route.id, url.searchParams, locals.user)) {
		case 'signIn':
			redirect(303, '/login');
		case 'changePassword':
			redirect(303, '/account/password');
		case 'forbidden':
			if (isRepeatedForm(event)) redirect(303, url.pathname + url.search);
			return refuse(event);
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
