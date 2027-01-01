import { expect, it } from 'vitest';
import { LoginLimiter } from './login-limiter.ts';

it('blocks only the failing address, and only for a while', () => {
	const limiter = new LoginLimiter();
	for (let i = 0; i < 10; i++) {
		expect(limiter.isBlocked('a', 0)).toBe(false);
		limiter.recordFailure('a', 0);
	}
	expect(limiter.isBlocked('a', 0)).toBe(true);
	expect(limiter.isBlocked('b', 0)).toBe(false);
	expect(limiter.isBlocked('a', 15 * 60 * 1000)).toBe(false);
});

it('forgets failures after a successful login', () => {
	const limiter = new LoginLimiter();
	for (let i = 0; i < 10; i++) limiter.recordFailure('a', 0);
	limiter.reset('a');
	expect(limiter.isBlocked('a', 0)).toBe(false);
});
