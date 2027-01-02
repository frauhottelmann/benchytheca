import { createHmac } from 'node:crypto';

// What all authenticator apps support: SHA-1, six digits, 30 seconds
const STEP_SECONDS = 30;
const DIGITS = 6;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function toBase32(bytes: Uint8Array): string {
	const bits = [...bytes].map((byte) => byte.toString(2).padStart(8, '0')).join('');
	return (bits.match(/.{1,5}/g) ?? [])
		.map((group) => BASE32[parseInt(group.padEnd(5, '0'), 2)])
		.join('');
}

export function fromBase32(text: string): Buffer {
	const bits = [...text].map((letter) => BASE32.indexOf(letter).toString(2).padStart(5, '0'));
	const bytes = bits.join('').match(/.{8}/g) ?? [];
	return Buffer.from(bytes.map((byte) => parseInt(byte, 2)));
}

export const stepAt = (now: number): number => Math.floor(now / 1000 / STEP_SECONDS);

/** The code of RFC 6238 for a time step */
export function totpCode(secret: string, step: number): string {
	const counter = Buffer.alloc(8);
	counter.writeBigUInt64BE(BigInt(step));
	const digest = createHmac('sha1', fromBase32(secret)).update(counter).digest();
	const offset = digest[digest.length - 1] & 0xf;
	const number = digest.readUInt32BE(offset) & 0x7fffffff;
	return String(number % 10 ** DIGITS).padStart(DIGITS, '0');
}

/**
 * Returns the time step a code belongs to, which has to be later than the last one used. The
 * neighbouring steps count as well, as clocks differ and typing takes time.
 */
export function matchStep(
	secret: string,
	code: string,
	lastStep: number,
	now: number
): number | undefined {
	const current = stepAt(now);
	return [current - 1, current, current + 1].find(
		(step) => step > lastStep && totpCode(secret, step) === code
	);
}

/** What the QR code contains */
export function totpUri(secret: string, user: string, host: string): string {
	const label = encodeURIComponent(`Benchytheca (${host}):${user}`);
	const issuer = encodeURIComponent(`Benchytheca (${host})`);
	return `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}`;
}
