import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Auth, SESSION_SECONDS } from './auth.ts';
import { openDb, type Db } from './db/index.ts';
import { sessions } from './db/schema.ts';

let dir: string;
let db: Db;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'benchytheca-'));
	db = openDb(dir);
});

afterEach(() => {
	db.$client.close();
	rmSync(dir, { recursive: true });
});

describe('Auth', () => {
	it('accepts only the configured password', () => {
		const auth = new Auth(db, 'geheim');
		expect(auth.checkPassword('geheim')).toBe(true);
		expect(auth.checkPassword('Geheim')).toBe(false);
		expect(auth.checkPassword('')).toBe(false);
	});

	it('keeps sessions across a restart and never stores the token', () => {
		const token = new Auth(db, 'geheim').createSession();
		db.$client.close();
		db = openDb(dir);
		expect(new Auth(db, 'geheim').isValidSession(token)).toBe(true);
		expect(db.select().from(sessions).get()?.id).not.toBe(token);
	});

	it('ends sessions on logout, expiry and password change', () => {
		const auth = new Auth(db, 'geheim');
		const token = auth.createSession(0);
		expect(auth.isValidSession(token, SESSION_SECONDS * 1000 - 1)).toBe(true);
		expect(auth.isValidSession(token, SESSION_SECONDS * 1000)).toBe(false);
		expect(new Auth(db, 'neu').isValidSession(token, 1)).toBe(false);
		auth.deleteSession(token);
		expect(auth.isValidSession(token, 1)).toBe(false);
	});

	it('rejects unknown and missing tokens', () => {
		const auth = new Auth(db, 'geheim');
		expect(auth.isValidSession(undefined)).toBe(false);
		expect(auth.isValidSession('erfunden')).toBe(false);
	});

	it('removes expired sessions when a new one starts', () => {
		const auth = new Auth(db, 'geheim');
		auth.createSession(0);
		auth.createSession(SESSION_SECONDS * 1000);
		expect(db.select().from(sessions).all()).toHaveLength(1);
	});
});
