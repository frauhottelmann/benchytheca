import { createHash, randomBytes } from 'node:crypto';
import { and, count, eq } from 'drizzle-orm';
import type { Db } from './db/index.ts';
import { recoveryCodes, users } from './db/schema.ts';
import { randomCode } from './password.ts';
import { matchStep, toBase32 } from './totp.ts';

const RECOVERY_CODES = 10;

/** Spaces and hyphens only make codes easier to read. */
const plain = (code: string) => code.toLowerCase().replace(/[\s-]/g, '');
// The codes are random and long enough that a fast hash is fine
const hashCode = (code: string) => createHash('sha256').update(plain(code)).digest('hex');

const load = (db: Db, userId: number) => db.select().from(users).where(eq(users.id, userId)).get();

export function twoFactorState(db: Db, userId: number) {
	const user = load(db, userId)!;
	const { n } = db
		.select({ n: count() })
		.from(recoveryCodes)
		.where(eq(recoveryCodes.userId, userId))
		.get()!;
	return {
		enabled: user.totpEnabled,
		/** Only as long as the setup has not been finished */
		secret: user.totpEnabled ? null : user.totpSecret,
		recoveryCodesLeft: n
	};
}

/** Creates a secret, which has no effect until a first code confirms it. */
export function startTwoFactor(db: Db, userId: number): void {
	db.update(users)
		.set({ totpSecret: toBase32(randomBytes(20)), totpStep: 0 })
		.where(and(eq(users.id, userId), eq(users.totpEnabled, false)))
		.run();
}

/** Returns the recovery codes, or undefined if the code is wrong. */
export function confirmTwoFactor(
	db: Db,
	userId: number,
	code: string,
	now = Date.now()
): string[] | undefined {
	const user = load(db, userId);
	if (!user?.totpSecret || user.totpEnabled) return undefined;
	const step = matchStep(user.totpSecret, plain(code), user.totpStep, now);
	if (step === undefined) return undefined;
	db.update(users).set({ totpEnabled: true, totpStep: step }).where(eq(users.id, userId)).run();
	return renewRecoveryCodes(db, userId);
}

/** Replaces all recovery codes. They cannot be read again later. */
export function renewRecoveryCodes(db: Db, userId: number): string[] {
	const codes = Array.from({ length: RECOVERY_CODES }, () => randomCode(2, 5));
	db.transaction((tx) => {
		tx.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId)).run();
		tx.insert(recoveryCodes)
			.values(codes.map((code) => ({ userId, hash: hashCode(code) })))
			.run();
	});
	return codes;
}

export function disableTwoFactor(db: Db, userId: number): void {
	db.transaction((tx) => {
		tx.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId)).run();
		tx.update(users)
			.set({ totpSecret: null, totpEnabled: false, totpStep: 0 })
			.where(eq(users.id, userId))
			.run();
	});
}

/** Accepts a code from the app or a recovery code, each of them only once. */
export function useCode(db: Db, userId: number, code: string, now = Date.now()): boolean {
	const user = load(db, userId);
	if (!user?.totpSecret || !user.totpEnabled) return false;
	const step = matchStep(user.totpSecret, plain(code), user.totpStep, now);
	if (step !== undefined) {
		db.update(users).set({ totpStep: step }).where(eq(users.id, userId)).run();
		return true;
	}
	const { changes } = db
		.delete(recoveryCodes)
		.where(and(eq(recoveryCodes.userId, userId), eq(recoveryCodes.hash, hashCode(code))))
		.run();
	return changes > 0;
}
