// Also used by reset-password.ts, which runs without the built app. Hence no other imports.
import { randomBytes, randomInt, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const COST = { N: 2 ** 15, r: 8, p: 3 };
const KEY_BYTES = 32;

export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 1000;

function derive(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		scrypt(
			// The same character may be entered in different ways, depending on the device
			password.normalize('NFC'),
			salt,
			KEY_BYTES,
			{ ...options, maxmem: 256 * options.N! * options.r! },
			(error, key) => (error ? reject(error) : resolve(key))
		);
	});
}

/** The costs are part of the result, so they can be raised later. */
export async function hashPassword(password: string): Promise<string> {
	const salt = randomBytes(16);
	const key = await derive(password, salt, COST);
	const { N, r, p } = COST;
	return ['scrypt', N, r, p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

// Takes as long as a real one, so that the answer does not tell whether a user exists
const DUMMY = ['scrypt', COST.N, COST.r, COST.p, 'AAAAAAAAAAAAAAAAAAAAAA', 'A'.repeat(43)].join(
	'$'
);

export async function verifyPassword(password: string, hash: string | undefined): Promise<boolean> {
	if (password.length > MAX_PASSWORD) return false;
	const [, N, r, p, salt, key] = (hash || DUMMY).split('$');
	const actual = await derive(password, Buffer.from(salt, 'base64url'), {
		N: Number(N),
		r: Number(r),
		p: Number(p)
	});
	return timingSafeEqual(actual, Buffer.from(key, 'base64url')) && Boolean(hash);
}

/** Without letters and digits that look alike */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/** Something random that a person can type, for example "k7mw-2xqd-9hrt" */
export function randomCode(groups: number, length: number): string {
	const letter = () => ALPHABET[randomInt(ALPHABET.length)];
	return Array.from({ length: groups }, () => Array.from({ length }, letter).join('')).join('-');
}

export const randomPassword = () => randomCode(3, 4);
