import { randomBytes } from 'node:crypto';
import { eq, lte } from 'drizzle-orm';
import type { Role } from '../roles.ts';
import { AttemptLimiter } from './attempt-limiter.ts';
import type { Db } from './db/index.ts';
import { sessions, users } from './db/schema.ts';
import { verifyPassword } from './password.ts';
import { hashToken } from './sessions.ts';
import { useCode } from './two-factor.ts';
import { userKey } from './users.ts';

export const SESSION_COOKIE = 'session';
export const SESSION_SECONDS = 30 * 24 * 60 * 60;
/** Between the password and the code */
export const CODE_COOKIE = 'sign-in';
export const CODE_SECONDS = 10 * 60;

/** What the app needs to know about whoever sends a request */
export interface SessionUser {
	id: number;
	name: string;
	role: Role;
	mustChangePassword: boolean;
}

export type SignInResult =
	{ token: string } | { codeToken: string } | 'tooManyAttempts' | 'wrongPassword';

const newToken = () => randomBytes(32).toString('base64url');

export class Auth {
	private readonly db: Db;
	private readonly perAddress = new AttemptLimiter(10);
	// Far more than someone who mistypes needs, so that it is hard to lock out another person
	private readonly perUser = new AttemptLimiter(100);
	// Only reached by those who know the password
	private readonly codes = new AttemptLimiter(10);
	private readonly ownPassword = new AttemptLimiter(10);
	/** Those who have entered their password, but not yet their code */
	private readonly waiting = new Map<
		string,
		{ userId: number; passwordHash: string; expiresAt: number }
	>();

	constructor(db: Db) {
		this.db = db;
	}

	async signIn(name: string, password: string, address: string): Promise<SignInResult> {
		const key = userKey(name).slice(0, 100);
		if (!this.perAddress.attempt(address, key) || !this.perUser.attempt(key)) {
			return 'tooManyAttempts';
		}
		const user = this.db.select().from(users).where(eq(users.key, key)).get();
		if (!(await verifyPassword(password, user?.passwordHash)) || !user) return 'wrongPassword';
		this.perAddress.succeeded(address, key);
		this.perUser.succeeded(key);
		if (!user.totpEnabled) return { token: this.createSession(user.id) };

		const now = Date.now();
		for (const [token, { expiresAt }] of this.waiting) {
			if (expiresAt <= now) this.waiting.delete(token);
		}
		const codeToken = newToken();
		const expiresAt = now + CODE_SECONDS * 1000;
		this.waiting.set(hashToken(codeToken), {
			userId: user.id,
			passwordHash: user.passwordHash,
			expiresAt
		});
		return { codeToken };
	}

	/** Whether the password has been entered and a code is expected */
	isWaiting(codeToken: string | undefined): boolean {
		return this.waitingUser(codeToken) !== undefined;
	}

	/** The second step. Takes a code from the app or a recovery code. */
	signInWithCode(
		codeToken: string | undefined,
		code: string
	): { token: string } | 'tooManyAttempts' | 'wrongCode' | 'expired' {
		const user = this.waitingUser(codeToken);
		if (!user) return 'expired';
		if (!this.codes.attempt(String(user.id))) return 'tooManyAttempts';
		if (user.totpEnabled && !useCode(this.db, user.id, code)) return 'wrongCode';
		this.codes.succeeded(String(user.id));
		this.waiting.delete(hashToken(codeToken!));
		return { token: this.createSession(user.id) };
	}

	private waitingUser(codeToken: string | undefined) {
		const entry = codeToken ? this.waiting.get(hashToken(codeToken)) : undefined;
		if (!entry || entry.expiresAt <= Date.now()) return undefined;
		const user = this.db.select().from(users).where(eq(users.id, entry.userId)).get();
		// The password may have been changed in the meantime
		return user?.passwordHash === entry.passwordHash ? user : undefined;
	}

	/** For actions that someone at an unattended browser must not be able to do */
	async confirmPassword(
		userId: number,
		password: string
	): Promise<'tooManyAttempts' | 'wrongPassword' | undefined> {
		if (!this.ownPassword.attempt(String(userId))) return 'tooManyAttempts';
		const user = this.db.select().from(users).where(eq(users.id, userId)).get();
		if (!(await verifyPassword(password, user?.passwordHash))) return 'wrongPassword';
		this.ownPassword.succeeded(String(userId));
		return undefined;
	}

	/** Starts a session and returns the token for the cookie. */
	createSession(userId: number, now = Date.now()): string {
		this.db
			.delete(sessions)
			.where(lte(sessions.expiresAt, new Date(now)))
			.run();
		const token = newToken();
		const expiresAt = new Date(now + SESSION_SECONDS * 1000);
		this.db
			.insert(sessions)
			.values({ id: hashToken(token), userId, expiresAt })
			.run();
		return token;
	}

	userOf(token: string | undefined, now = Date.now()): SessionUser | null {
		if (!token) return null;
		const row = this.db
			.select({
				id: users.id,
				name: users.name,
				role: users.role,
				mustChangePassword: users.mustChangePassword,
				expiresAt: sessions.expiresAt
			})
			.from(sessions)
			.innerJoin(users, eq(users.id, sessions.userId))
			.where(eq(sessions.id, hashToken(token)))
			.get();
		if (!row || row.expiresAt.getTime() <= now) return null;
		const { expiresAt: _, ...user } = row;
		return user;
	}

	deleteSession(token: string): void {
		this.db
			.delete(sessions)
			.where(eq(sessions.id, hashToken(token)))
			.run();
	}
}
