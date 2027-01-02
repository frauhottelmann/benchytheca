import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Auth, SESSION_SECONDS } from './auth.ts';
import { openDb, type Db } from './db/index.ts';
import { recoveryCodes, sessions, users } from './db/schema.ts';
import { stepAt, totpCode } from './totp.ts';
import {
	confirmTwoFactor,
	disableTwoFactor,
	renewRecoveryCodes,
	startTwoFactor,
	twoFactorState,
	useCode
} from './two-factor.ts';
import {
	changePassword,
	createUser,
	isFirstStart,
	listUsers,
	prepareFirstAdmin,
	removeUser,
	resetPassword,
	updateUser
} from './users.ts';

let dir: string;
let db: Db;
let auth: Auth;

beforeEach(async () => {
	dir = mkdtempSync(join(tmpdir(), 'benchytheca-'));
	db = openDb(dir);
	await prepareFirstAdmin(db, 'geheim');
	auth = new Auth(db);
});

afterEach(() => {
	db.$client.close();
	rmSync(dir, { recursive: true });
});

const signIn = (name: string, password: string, address = 'a') =>
	auth.signIn(name, password, address);

async function tokenOf(name: string, password: string): Promise<string> {
	const result = await signIn(name, password);
	if (typeof result === 'string' || !('token' in result)) throw new Error(JSON.stringify(result));
	return result.token;
}

const idOf = (name: string) => listUsers(db).find((user) => user.name === name)!.id;

describe('the first admin', () => {
	it('gets the password from the settings, but only once', async () => {
		await prepareFirstAdmin(db, 'anderes');
		await prepareFirstAdmin(db, undefined);
		expect(await signIn('admin', 'anderes')).toBe('wrongPassword');
		expect(isFirstStart(db)).toBe(true);
		const token = await tokenOf(' Admin ', 'geheim');
		expect(auth.userOf(token)).toMatchObject({ role: 'admin', mustChangePassword: false });
		expect(isFirstStart(db)).toBe(false);
	});

	it('cannot sign in without one', async () => {
		db.update(users).set({ passwordHash: '' }).run();
		await expect(prepareFirstAdmin(db, undefined)).rejects.toThrow(/PASSWORD/);
		expect(await signIn('admin', '')).toBe('wrongPassword');
	});
});

describe('sessions', () => {
	it('outlast a restart, and the token is never stored', async () => {
		const token = await tokenOf('admin', 'geheim');
		db.$client.close();
		db = openDb(dir);
		expect(new Auth(db).userOf(token)?.name).toBe('admin');
		expect(db.select().from(sessions).get()?.id).not.toBe(token);
	});

	it('end on logout and expiry', () => {
		const token = auth.createSession(1, 0);
		expect(auth.userOf(token, SESSION_SECONDS * 1000 - 1)).not.toBeNull();
		expect(auth.userOf(token, SESSION_SECONDS * 1000)).toBeNull();
		auth.deleteSession(token);
		expect(auth.userOf(token, 1)).toBeNull();
		expect(auth.userOf(undefined)).toBeNull();
		expect(auth.userOf('erfunden')).toBeNull();
	});

	it('are removed once expired when a new one starts', () => {
		auth.createSession(1, 0);
		auth.createSession(1, SESSION_SECONDS * 1000);
		expect(db.select().from(sessions).all()).toHaveLength(1);
	});
});

describe('limits', () => {
	it('blocks an address, also for attempts at the same time', async () => {
		const results = await Promise.all(Array.from({ length: 14 }, () => signIn('admin', 'falsch')));
		expect(results.filter((result) => result === 'tooManyAttempts')).toHaveLength(4);
		expect(await signIn('admin', 'geheim')).toBe('tooManyAttempts');
		expect(await signIn('admin', 'geheim', 'b')).toHaveProperty('token');
	});

	it('cannot be reset by signing in as someone else', async () => {
		const password = await createUser(db, 'Eva', 'viewer');
		for (let i = 0; i < 9; i++) await signIn('admin', 'falsch');
		await tokenOf('Eva', password);
		expect(await signIn('admin', 'falsch')).toBe('wrongPassword');
		expect(await signIn('admin', 'falsch')).toBe('tooManyAttempts');
	});

	it('forgets own mistakes after signing in', async () => {
		for (let round = 0; round < 2; round++) {
			for (let i = 0; i < 9; i++) expect(await signIn('admin', 'falsch')).toBe('wrongPassword');
			await tokenOf('admin', 'geheim');
		}
	});

	it('treats unknown users like wrong passwords', async () => {
		expect(await signIn('niemand', 'geheim')).toBe('wrongPassword');
		expect(await signIn('', '')).toBe('wrongPassword');
	});
});

describe('users', () => {
	it('replace their first password, which ends the other sessions', async () => {
		const first = await createUser(db, '  Eva  Maria ', 'editor');
		const [token, other] = [await tokenOf('eva maria', first), await tokenOf('EVA MARIA', first)];
		expect(auth.userOf(token)).toMatchObject({ name: 'Eva Maria', mustChangePassword: true });
		const id = idOf('Eva Maria');
		await expect(changePassword(db, id, 'kurz', token)).rejects.toThrow('passwordTooShort');
		await changePassword(db, id, 'lang genug', token);
		expect(auth.userOf(token)).toMatchObject({ mustChangePassword: false });
		expect(auth.userOf(other)).toBeNull();
		expect(await signIn('Eva Maria', first)).toBe('wrongPassword');
		expect(await auth.confirmPassword(id, 'lang genug')).toBeUndefined();
		expect(await auth.confirmPassword(id, first)).toBe('wrongPassword');

		const second = await resetPassword(db, id);
		expect(auth.userOf(token)).toBeNull();
		expect(auth.userOf(await tokenOf('Eva Maria', second))?.mustChangePassword).toBe(true);
	});

	it('have unique, sensible names', async () => {
		for (const name of ['admin', 'ADMIN ']) {
			await expect(createUser(db, name, 'viewer')).rejects.toThrow('nameTaken');
		}
		for (const name of ['', '  ', 'x'.repeat(51), 'a\u202eb']) {
			await expect(createUser(db, name, 'viewer')).rejects.toThrow('invalidName');
		}
		await createUser(db, 'Eva', 'viewer');
		expect(() => updateUser(db, idOf('Eva'), { name: 'admin', role: 'viewer' })).toThrow(
			'nameTaken'
		);
		updateUser(db, idOf('Eva'), { name: 'eva', role: 'viewer' });
		expect(listUsers(db).map(({ name }) => name)).toEqual(['admin', 'eva']);
	});

	it('are signed out when their role changes', async () => {
		const token = await tokenOf('Eva', await createUser(db, 'Eva', 'viewer'));
		updateUser(db, idOf('Eva'), { name: 'Eva M.', role: 'viewer' });
		expect(auth.userOf(token)?.name).toBe('Eva M.');
		updateUser(db, idOf('Eva M.'), { name: 'Eva M.', role: 'editor' });
		expect(auth.userOf(token)).toBeNull();
	});

	it('always include an admin', async () => {
		const token = await tokenOf('Eva', await createUser(db, 'Eva', 'editor'));
		expect(() => removeUser(db, 1)).toThrow('lastAdmin');
		expect(() => updateUser(db, 1, { name: 'admin', role: 'editor' })).toThrow('lastAdmin');
		updateUser(db, idOf('Eva'), { name: 'Eva', role: 'admin' });
		removeUser(db, 1);
		expect(listUsers(db)).toHaveLength(1);
		expect(() => removeUser(db, idOf('Eva'))).toThrow('lastAdmin');
		expect(auth.userOf(token)).toBeNull();
	});
});

describe('the second factor', () => {
	const now = Date.now();
	const code = (offset = 0) =>
		totpCode(db.select().from(users).get()!.totpSecret!, stepAt(now) + offset);

	function enable(): string[] {
		startTwoFactor(db, 1);
		return confirmTwoFactor(db, 1, code(), now)!;
	}

	it('only applies after a first correct code', async () => {
		startTwoFactor(db, 1);
		expect(twoFactorState(db, 1)).toMatchObject({ enabled: false });
		expect(await signIn('admin', 'geheim')).toHaveProperty('token');
		expect(confirmTwoFactor(db, 1, 'abc', now)).toBeUndefined();
		expect(confirmTwoFactor(db, 1, code(5), now)).toBeUndefined();
		expect(confirmTwoFactor(db, 1, code(), now)).toHaveLength(10);
		expect(twoFactorState(db, 1)).toEqual({ enabled: true, secret: null, recoveryCodesLeft: 10 });
		// Starting again must not replace the secret in use
		const { totpSecret } = db.select().from(users).get()!;
		startTwoFactor(db, 1);
		expect(db.select().from(users).get()!.totpSecret).toBe(totpSecret);
	});

	it('takes each code once', () => {
		enable();
		expect(useCode(db, 1, code(), now)).toBe(false);
		expect(useCode(db, 1, code(-1), now)).toBe(false);
		const next = code(1);
		expect(useCode(db, 1, `${next.slice(0, 3)} ${next.slice(3)}`, now)).toBe(true);
		expect(useCode(db, 1, next, now)).toBe(false);
	});

	it('takes each recovery code once', () => {
		const codes = enable();
		expect(new Set(codes).size).toBe(10);
		expect(
			db
				.select()
				.from(recoveryCodes)
				.all()
				.map(({ hash }) => hash)
		).not.toContain(codes[0]);
		expect(useCode(db, 1, ` ${codes[0].toUpperCase().replace('-', ' ')}`)).toBe(true);
		expect(useCode(db, 1, codes[0])).toBe(false);
		const fresh = renewRecoveryCodes(db, 1);
		expect(useCode(db, 1, codes[1])).toBe(false);
		expect(useCode(db, 1, fresh[1])).toBe(true);
		disableTwoFactor(db, 1);
		expect(useCode(db, 1, fresh[2])).toBe(false);
		expect(twoFactorState(db, 1)).toEqual({ enabled: false, secret: null, recoveryCodesLeft: 0 });
	});

	async function enterPassword(): Promise<string> {
		const result = await signIn('admin', 'geheim');
		if (typeof result === 'string' || !('codeToken' in result)) throw new Error('No code asked');
		return result.codeToken;
	}

	it('is asked for after the password', async () => {
		const [recovery] = enable();
		const codeToken = await enterPassword();
		expect(auth.userOf(codeToken)).toBeNull();
		expect(auth.signInWithCode(codeToken, '000')).toBe('wrongCode');
		const result = auth.signInWithCode(codeToken, recovery);
		expect(result).toHaveProperty('token');
		expect(auth.isWaiting(codeToken)).toBe(false);
		expect(auth.signInWithCode(codeToken, recovery)).toBe('expired');
		expect(auth.signInWithCode(undefined, recovery)).toBe('expired');
	});

	it('limits wrong codes, even with a new start', async () => {
		const [recovery] = enable();
		for (let i = 0; i < 10; i++) {
			expect(auth.signInWithCode(await enterPassword(), '000')).toBe('wrongCode');
		}
		expect(auth.signInWithCode(await enterPassword(), recovery)).toBe('tooManyAttempts');
	});

	it('does not accept a code once the password has changed', async () => {
		const [recovery] = enable();
		const codeToken = await enterPassword();
		await resetPassword(db, 1);
		expect(auth.signInWithCode(codeToken, recovery)).toBe('expired');
	});
});
