import { atLeast, type Role } from '../roles.ts';

/**
 * Who may do what. Anything that is not listed is refused, and a test makes sure that every
 * address is listed. Actions of a page are written as in the address of the form.
 */
export const ACCESS: Record<string, Role | 'public'> = {
	'GET /healthz': 'public',
	'GET /licenses': 'public',
	'GET /login': 'public',
	'POST /login': 'public',
	'GET /login/code': 'public',
	'POST /login/code': 'public',
	'GET /language': 'public',
	'POST /language': 'public',
	// Needs a key that is only given to users, see slicer-links.ts
	'GET /slicer/[key]/[name]': 'public',

	'GET /': 'viewer',
	'GET /logout': 'viewer',
	'POST /logout': 'viewer',
	'GET /account': 'viewer',
	'GET /account/password': 'viewer',
	'POST /account/password': 'viewer',
	'GET /account/two-factor': 'viewer',
	'POST /account/two-factor?/start': 'viewer',
	'POST /account/two-factor?/confirm': 'viewer',
	'POST /account/two-factor?/renew': 'viewer',
	'POST /account/two-factor?/disable': 'viewer',

	'GET /folders/[...path]': 'viewer',
	'GET /search': 'viewer',
	'GET /models/[id]': 'viewer',
	'POST /models/[id]?/setCollections': 'viewer',
	'POST /models/[id]?/savePrinted': 'viewer',
	'POST /models/[id]?/saveNotes': 'viewer',
	'POST /models/[id]?/openInSlicer': 'viewer',
	'GET /models/[id]/file': 'viewer',
	'GET /objects/[id]': 'viewer',
	'POST /objects/[id]?/saveNotes': 'viewer',
	'POST /objects/[id]?/setCollections': 'viewer',
	'GET /objects/[id]/download': 'viewer',
	'GET /collections': 'viewer',
	'POST /collections?/create': 'viewer',
	'GET /collections/add': 'viewer',
	'POST /collections/add?/choose': 'viewer',
	'POST /collections/add?/add': 'viewer',
	'GET /collections/[id]': 'viewer',
	'POST /collections/[id]?/save': 'viewer',
	'POST /collections/[id]?/remove': 'viewer',
	'POST /collections/[id]?/delete': 'viewer',
	'GET /download/[...path]': 'viewer',
	'GET /previews/[checksum]': 'viewer',

	'POST /folders/[...path]?/createFolder': 'editor',
	'POST /models/[id]?/save': 'editor',
	'POST /objects/[id]?/save': 'editor',
	'POST /objects/[id]?/setCover': 'editor',
	'POST /objects/[id]?/remove': 'editor',
	'POST /objects/[id]?/dissolve': 'editor',
	'GET /previews/missing': 'editor',
	'PUT /previews/[checksum]': 'editor',
	'GET /scan': 'editor',
	'POST /scan': 'editor',
	'GET /upload/[...path]': 'editor',
	'PUT /upload/[...path]': 'editor',
	'GET /missing': 'editor',
	'POST /missing?/forget': 'editor',
	'GET /duplicates': 'editor',
	'POST /duplicates?/delete': 'editor',
	'GET /organize': 'editor',
	'POST /organize?/choose': 'editor',
	'POST /organize?/group': 'editor',
	'POST /organize?/rename': 'editor',
	'POST /organize?/move': 'editor',
	'POST /organize?/delete': 'editor',
	'GET /trash': 'editor',
	'POST /trash?/restore': 'editor',

	'POST /trash?/purge': 'admin',
	'GET /users': 'admin',
	'POST /users?/create': 'admin',
	'POST /users?/update': 'admin',
	'POST /users?/resetPassword': 'admin',
	'POST /users?/resetTwoFactor': 'admin',
	'POST /users?/remove': 'admin'
};

/** What is still possible before a password given out by someone else has been replaced */
const BEFORE_PASSWORD_CHANGE = new Set([
	'GET /account/password',
	'POST /account/password',
	'POST /logout'
]);

export type Verdict = 'allowed' | 'signIn' | 'changePassword' | 'forbidden';

export function checkAccess(
	method: string,
	/** Undefined when there is no such address */
	route: string | null | undefined,
	params: URLSearchParams,
	user: { role: Role; mustChangePassword: boolean } | null
): Verdict {
	// SvelteKit runs the action named by the first parameter that starts with a slash
	const action = method === 'POST' && [...params.keys()].find((key) => key.startsWith('/'));
	const key = `${method === 'HEAD' ? 'GET' : method} ${route}${action ? `?${action}` : ''}`;
	const needed = Object.hasOwn(ACCESS, key) ? ACCESS[key] : undefined;
	if (needed === 'public') return 'allowed';
	if (!user) return 'signIn';
	if (user.mustChangePassword && !BEFORE_PASSWORD_CHANGE.has(key)) return 'changePassword';
	// Leads to the page that says so
	if (!route) return 'allowed';
	return needed && atLeast(user.role, needed) ? 'allowed' : 'forbidden';
}
