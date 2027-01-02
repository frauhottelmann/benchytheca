import { createHash } from 'node:crypto';
import { and, eq, ne } from 'drizzle-orm';
import type { Db } from './db/index.ts';
import { sessions } from './db/schema.ts';

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Signs a user out everywhere, except in the browser with this token. */
export function endSessions(db: Db, userId: number, exceptToken?: string): void {
	db.delete(sessions)
		.where(
			and(
				eq(sessions.userId, userId),
				exceptToken ? ne(sessions.id, hashToken(exceptToken)) : undefined
			)
		)
		.run();
}
