import { expect, it } from 'vitest';
import { fromBase32, matchStep, stepAt, toBase32, totpCode, totpUri } from './totp.ts';

const secret = toBase32(Buffer.from('12345678901234567890'));

it.each([
	[59, '287082'],
	[1111111109, '081804'],
	[1111111111, '050471'],
	[1234567890, '005924'],
	[2000000000, '279037'],
	[20000000000, '353130']
])('matches RFC 6238 at %i seconds', (seconds, code) => {
	expect(totpCode(secret, stepAt(seconds * 1000))).toBe(code);
});

it('encodes as in RFC 4648', () => {
	expect(toBase32(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
	expect(fromBase32('MZXW6YTBOI').toString()).toBe('foobar');
});

it('allows one step of difference, but nothing that was used', () => {
	const now = 3_000_000;
	for (const offset of [-2, -1, 0, 1, 2]) {
		const step = stepAt(now) + offset;
		const expected = Math.abs(offset) < 2 ? step : undefined;
		expect(matchStep(secret, totpCode(secret, step), 0, now)).toBe(expected);
		expect(matchStep(secret, totpCode(secret, step), step, now)).toBeUndefined();
	}
});

it('names the user and the host in the QR code', () => {
	const uri = new URL(totpUri(secret, 'Jörg & Co', 'x300.lan'));
	expect(decodeURIComponent(uri.pathname)).toContain('Benchytheca (x300.lan):Jörg & Co');
	expect(uri.searchParams.get('secret')).toBe(secret);
	expect(uri.searchParams.get('issuer')).toBe('Benchytheca (x300.lan)');
});
