import { and, asc, count, eq, ne } from 'drizzle-orm';
import type { UserErrorCode } from '../i18n.ts';
import type { Role } from '../roles.ts';
import { ConfigError } from './config.ts';
import type { Db } from './db/index.ts';
import { sessions, users } from './db/schema.ts';
import { hashPassword, MAX_PASSWORD, MIN_PASSWORD, randomPassword } from './password.ts';
import { endSessions } from './sessions.ts';

const MAX_NAME = 50;

const cleanName = (name: string) => name.normalize('NFC').trim().replace(/\s+/g, ' ');
export const userKey = (name: string) => cleanName(name).toLowerCase();

/** A refusal that the page explains */
export class UserError extends Error {
	readonly code: UserErrorCode;

	constructor(code: UserErrorCode) {
		super(code);
		this.code = code;
	}
}

/** Gives the first admin, which the database comes with, the password from the settings. */
export async function prepareFirstAdmin(db: Db, password: string | undefined): Promise<void> {
	const withoutPassword = eq(users.passwordHash, '');
	if (!db.select().from(users).where(withoutPassword).get()) return;
	if (!password) {
		throw new ConfigError('PASSWORD is missing. Set it to the first password of the user "admin".');
	}
	const passwordHash = await hashPassword(password);
	db.update(users).set({ passwordHash }).where(withoutPassword).run();
}

/** Whether nobody has signed in yet, and the login page should say what the first user is called */
export function isFirstStart(db: Db): boolean {
	if (db.select().from(sessions).limit(1).get()) return false;
	const keys = db.select({ key: users.key }).from(users).limit(2).all();
	return keys.length === 1 && keys[0].key === 'admin';
}

export const listUsers = (db: Db) =>
	db
		.select({
			id: users.id,
			name: users.name,
			role: users.role,
			twoFactor: users.totpEnabled,
			mustChangePassword: users.mustChangePassword
		})
		.from(users)
		.orderBy(asc(users.key))
		.all();

function checkName(db: Db, input: string, ownId = 0): { name: string; key: string } {
	const name = cleanName(input);
	if (!name || name.length > MAX_NAME || /\p{C}/u.test(name)) throw new UserError('invalidName');
	const key = userKey(name);
	const taken = db
		.select()
		.from(users)
		.where(and(eq(users.key, key), ne(users.id, ownId)))
		.get();
	if (taken) throw new UserError('nameTaken');
	return { name, key };
}

/** Returns a password for the first time, which the user then has to replace. */
export async function createUser(db: Db, name: string, role: Role): Promise<string> {
	const password = randomPassword();
	const passwordHash = await hashPassword(password);
	// Only now, as another request may have taken the name while hashing
	const names = checkName(db, name);
	db.insert(users)
		.values({ ...names, role, passwordHash, mustChangePassword: true })
		.run();
	return password;
}

function keepAnAdmin(db: Db, exceptId: number): void {
	const { n } = db
		.select({ n: count() })
		.from(users)
		.where(and(eq(users.role, 'admin'), ne(users.id, exceptId)))
		.get()!;
	if (n === 0) throw new UserError('lastAdmin');
}

/** `exceptToken` is the session of whoever makes the change. */
export function updateUser(
	db: Db,
	id: number,
	input: { name: string; role: Role },
	exceptToken?: string
): void {
	db.transaction(() => {
		const user = db.select().from(users).where(eq(users.id, id)).get();
		if (!user) return;
		const names = checkName(db, input.name, id);
		if (input.role !== 'admin') keepAnAdmin(db, id);
		db.update(users)
			.set({ ...names, role: input.role })
			.where(eq(users.id, id))
			.run();
		if (input.role !== user.role) endSessions(db, id, exceptToken);
	});
}

/** Returns a new password, which the user then has to replace. */
export async function resetPassword(db: Db, id: number): Promise<string> {
	const password = randomPassword();
	await storePassword(db, id, password, true);
	return password;
}

export async function changePassword(
	db: Db,
	id: number,
	password: string,
	exceptToken: string | undefined
): Promise<void> {
	if (password.length < MIN_PASSWORD) throw new UserError('passwordTooShort');
	if (password.length > MAX_PASSWORD) throw new UserError('passwordTooLong');
	await storePassword(db, id, password, false, exceptToken);
}

async function storePassword(
	db: Db,
	id: number,
	password: string,
	mustChangePassword: boolean,
	exceptToken?: string
): Promise<void> {
	const passwordHash = await hashPassword(password);
	db.transaction(() => {
		db.update(users).set({ passwordHash, mustChangePassword }).where(eq(users.id, id)).run();
		endSessions(db, id, exceptToken);
	});
}

/** Notes, sessions and codes of the user go with them. */
export function removeUser(db: Db, id: number): void {
	db.transaction(() => {
		keepAnAdmin(db, id);
		db.delete(users).where(eq(users.id, id)).run();
	});
}
