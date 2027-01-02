const WINDOW_MS = 15 * 60 * 1000;

/** Blocks a key, such as an address, after too many failures, until the window has passed. */
export class AttemptLimiter {
	private readonly entries = new Map<string, { resetAt: number; counts: Map<string, number> }>();
	private readonly max: number;

	constructor(max: number) {
		this.max = max;
	}

	/**
	 * To be called before checking, so that many attempts at the same time count as well. Returns
	 * false when blocked. `who` tells apart whose attempts a success clears.
	 */
	attempt(key: string, who = '', now = Date.now()): boolean {
		for (const [other, { resetAt }] of this.entries) {
			if (resetAt <= now) this.entries.delete(other);
		}
		const entry = this.entries.get(key) ?? { resetAt: now + WINDOW_MS, counts: new Map() };
		const total = [...entry.counts.values()].reduce((sum, count) => sum + count, 0);
		if (total >= this.max) return false;
		entry.counts.set(who, (entry.counts.get(who) ?? 0) + 1);
		this.entries.set(key, entry);
		return true;
	}

	/** Forgets the attempts of this person only. Others keep theirs, even at the same address. */
	succeeded(key: string, who = ''): void {
		this.entries.get(key)?.counts.delete(who);
	}
}
