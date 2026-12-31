import { desc, lt } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { scans } from '../db/schema.ts';
import { ScanError, scanLibrary } from './scan.ts';

const KEPT_SCANS = 50;

export interface ScanStatus {
	running: boolean;
	/** Undefined while the folders are still being listed */
	progress?: { done: number; total: number };
	last?: typeof scans.$inferSelect;
}

/** Runs one scan at a time: on request, and `intervalMinutes` after the previous one. */
export class Scanner {
	private current?: Promise<void>;
	private again = false;
	private progress?: ScanStatus['progress'];
	private timer?: NodeJS.Timeout;
	private readonly stopping = new AbortController();

	constructor(
		private readonly db: Db,
		private readonly root: string,
		private readonly intervalMinutes: number
	) {}

	/** Starts a scan. If one is running, another follows, as it may have passed the change already. */
	request(): void {
		if (this.stopping.signal.aborted) return;
		if (this.current) {
			this.again = true;
			return;
		}
		clearTimeout(this.timer);
		this.current = this.run().finally(() => {
			this.current = undefined;
			this.progress = undefined;
			if (this.again) {
				this.again = false;
				this.request();
			} else if (this.intervalMinutes > 0 && !this.stopping.signal.aborted) {
				this.timer = setTimeout(() => this.request(), this.intervalMinutes * 60_000);
				this.timer.unref();
			}
		});
	}

	status(): ScanStatus {
		return {
			running: this.current !== undefined,
			progress: this.progress,
			last: this.db.select().from(scans).orderBy(desc(scans.id)).limit(1).get()
		};
	}

	stop(): void {
		clearTimeout(this.timer);
		this.stopping.abort();
	}

	private async run(): Promise<void> {
		const startedAt = new Date();
		const signal = this.stopping.signal;
		try {
			const result = await scanLibrary({
				db: this.db,
				root: this.root,
				signal,
				onProgress: (done, total) => (this.progress = { done, total })
			});
			this.record({
				startedAt,
				finishedAt: new Date(),
				unreadable: result.unreadable,
				unsettled: result.unsettled
			});
			console.log('Scan finished:', JSON.stringify(result));
		} catch (error) {
			// The database may be closed by now
			if (signal.aborted) return;
			console.error('Scan failed:', error);
			this.record({
				startedAt,
				finishedAt: new Date(),
				error: error instanceof ScanError ? error.code : 'unexpected'
			});
		}
	}

	private record(values: typeof scans.$inferInsert): void {
		const { id } = this.db.insert(scans).values(values).returning().get();
		this.db
			.delete(scans)
			.where(lt(scans.id, id - KEPT_SCANS))
			.run();
	}
}
