import type { Cookies } from '@sveltejs/kit';
import { SESSION_COOKIE, SESSION_SECONDS } from './auth.ts';

export const cookieOptions = (url: URL) => ({
	httpOnly: true,
	sameSite: 'lax' as const,
	// Browsers drop Secure cookies on plain http, which is how the app runs in a home network
	secure: url.protocol === 'https:'
});

export function startSession(cookies: Cookies, url: URL, token: string): void {
	cookies.set(SESSION_COOKIE, token, { ...cookieOptions(url), path: '/', maxAge: SESSION_SECONDS });
}
