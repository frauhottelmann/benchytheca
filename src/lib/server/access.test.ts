import { expect, it } from 'vitest';
import type { Role } from '../roles.ts';
import { ACCESS, checkAccess } from './access.ts';

const files = import.meta.glob<Record<string, unknown>>('/src/routes/**/+{page.server,server}.ts', {
	eager: true
});
const pages = Object.keys(import.meta.glob('/src/routes/**/+page.svelte'));
const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'fallback'];

it('lists every address of the app and nothing else', () => {
	const found = new Set<string>();
	const routeOf = (file: string) => file.slice('/src/routes'.length).replace(/\/\+.*$/, '') || '/';
	for (const file of pages) found.add(`GET ${routeOf(file)}`);
	for (const [file, module] of Object.entries(files)) {
		const route = routeOf(file);
		if (file.endsWith('+server.ts')) {
			for (const method of METHODS) if (module[method]) found.add(`${method} ${route}`);
			continue;
		}
		found.add(`GET ${route}`);
		for (const action of Object.keys((module.actions as object) ?? {})) {
			found.add(`POST ${route}${action === 'default' ? '' : `?/${action}`}`);
		}
	}
	expect(Object.keys(ACCESS).sort()).toEqual([...found].sort());
});

const user = (role: Role, mustChangePassword = false) => ({ role, mustChangePassword });
const check = (method: string, address: string, who: ReturnType<typeof user> | null) => {
	const [route, query] = address.split('?');
	return checkAccess(method, route, new URLSearchParams(query), who);
};

it('asks strangers to sign in', () => {
	expect(check('GET', '/login', null)).toBe('allowed');
	expect(check('GET', '/folders/[...path]', null)).toBe('signIn');
	expect(check('PUT', '/upload/[...path]', null)).toBe('signIn');
	expect(checkAccess('GET', null, new URLSearchParams(), null)).toBe('signIn');
});

it('tells actions of the same page apart', () => {
	expect(check('POST', '/models/[id]?/saveNotes', user('viewer'))).toBe('allowed');
	expect(check('POST', '/models/[id]?/save', user('viewer'))).toBe('forbidden');
	// The first one is what SvelteKit runs
	expect(check('POST', '/models/[id]?x=1&/save&/saveNotes', user('viewer'))).toBe('forbidden');
	expect(check('POST', '/models/[id]?/save', user('editor'))).toBe('allowed');
});

it('refuses what it does not know', () => {
	expect(check('POST', '/models/[id]', user('admin'))).toBe('forbidden');
	expect(check('POST', '/models/[id]?/constructor', user('admin'))).toBe('forbidden');
	expect(check('DELETE', '/models/[id]/file', user('admin'))).toBe('forbidden');
	expect(check('HEAD', '/models/[id]/file', user('viewer'))).toBe('allowed');
	expect(checkAccess('GET', null, new URLSearchParams(), user('viewer'))).toBe('allowed');
});

it('first wants a password of their own', () => {
	expect(check('GET', '/folders/[...path]', user('admin', true))).toBe('changePassword');
	expect(check('POST', '/users?/create', user('admin', true))).toBe('changePassword');
	expect(check('POST', '/account/password', user('viewer', true))).toBe('allowed');
	expect(check('POST', '/logout', user('viewer', true))).toBe('allowed');
});
