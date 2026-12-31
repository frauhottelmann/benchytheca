import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { eq, lte } from 'drizzle-orm';
import type { Db } from './db/index.ts';
import { sessions } from './db/schema.ts';

export const SESSION_COOKIE = 'session';
export const SESSION_SECONDS = 30 * 24 * 60 * 60;

const sha256 = (value: string) => createHash('sha256').update(value).digest();

export class Auth {
	constructor(
		private readonly db: Db,
		private readonly password: string
	) {}

	checkPassword(candidate: string): boolean {
		return timingSafeEqual(sha256(candidate), sha256(this.password));
	}

	/** Starts a session and returns the token for the cookie. */
	createSession(now = Date.now()): string {
		this.db
			.delete(sessions)
			.where(lte(sessions.expiresAt, new Date(now)))
			.run();
		const token = randomBytes(32).toString('base64url');
		this.db
			.insert(sessions)
			.values({ id: this.sessionId(token), expiresAt: new Date(now + SESSION_SECONDS * 1000) })
			.run();
		return token;
	}

	isValidSession(token: string | undefined, now = Date.now()): boolean {
		if (!token) return false;
		const session = this.db
			.select()
			.from(sessions)
			.where(eq(sessions.id, this.sessionId(token)))
			.get();
		return session !== undefined && session.expiresAt.getTime() > now;
	}

	deleteSession(token: string): void {
		this.db
			.delete(sessions)
			.where(eq(sessions.id, this.sessionId(token)))
			.run();
	}

	/** Keyed with the password, so changing the password ends every session. */
	private sessionId(token: string): string {
		return createHmac('sha256', this.password).update(token).digest('hex');
	}
}
