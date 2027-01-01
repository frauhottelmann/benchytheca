const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;

/** Blocks an address after too many wrong passwords, until the window has passed. */
export class LoginLimiter {
	private readonly failures = new Map<string, { count: number; resetAt: number }>();

	isBlocked(address: string, now = Date.now()): boolean {
		const entry = this.failures.get(address);
		return entry !== undefined && entry.resetAt > now && entry.count >= MAX_FAILURES;
	}

	recordFailure(address: string, now = Date.now()): void {
		for (const [key, entry] of this.failures) {
			if (entry.resetAt <= now) this.failures.delete(key);
		}
		const entry = this.failures.get(address);
		if (entry) entry.count++;
		else this.failures.set(address, { count: 1, resetAt: now + WINDOW_MS });
	}

	reset(address: string): void {
		this.failures.delete(address);
	}
}
