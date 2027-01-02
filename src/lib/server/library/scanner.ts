import { constants } from 'node:fs';
import { access } from 'node:fs/promises';
import { desc, lt } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { scans } from '../db/schema.ts';
import { removeUnusedPreviews, takeEmbeddedPreviews } from './previews.ts';
import { ScanError, scanLibrary } from './scan.ts';
import { purgeExpired } from './trash.ts';

const KEPT_SCANS = 50;

export interface ScanStatus {
	/** Also while a requested scan waits for changes to files */
	running: boolean;
	/** Undefined while the folders are still being listed */
	progress?: { done: number; total: number };
	last?: typeof scans.$inferSelect;
	/** Whether files and folders can be added and changed */
	writable: boolean;
}

/** Runs one scan at a time: on request, and `intervalMinutes` after the previous one. */
export class Scanner {
	private current?: Promise<void>;
	private again = false;
	private progress?: ScanStatus['progress'];
	private timer?: NodeJS.Timeout;
	private writable?: boolean;
	private addedMeanwhile = new Set<string>();
	private readonly stopping = new AbortController();
	private interrupt = new AbortController();
	private held = false;
	/** Ends when the last change that was requested so far is done */
	private changes: Promise<unknown> = Promise.resolve();

	constructor(
		private readonly db: Db,
		private readonly root: string,
		private readonly dataDir: string,
		private readonly intervalMinutes: number
	) {}

	/** Starts a scan. If one is running, another follows, as it may have passed the change already. */
	request(): void {
		if (this.stopping.signal.aborted) return;
		if (this.current || this.held) {
			this.again = true;
			return;
		}
		clearTimeout(this.timer);
		this.current = this.run().finally(() => {
			this.current = undefined;
			this.progress = undefined;
			if (!this.held) this.continue();
		});
	}

	private continue(): void {
		if (this.again) {
			this.again = false;
			this.request();
		} else if (this.intervalMinutes > 0 && !this.stopping.signal.aborted) {
			this.timer = setTimeout(() => this.request(), this.intervalMinutes * 60_000);
			this.timer.unref();
		}
	}

	/** Runs changes to the model folder and their records one after the other. */
	changing<T>(work: () => Promise<T>): Promise<T> {
		const result = this.changes.then(work);
		this.changes = result.catch(() => {});
		return result;
	}

	/**
	 * For changes that a scan must not see halfway, such as moving a folder. A running scan is
	 * broken off and starts again afterwards. It only reads again what it had not finished.
	 */
	paused<T>(work: () => Promise<T>): Promise<T> {
		return this.changing(async () => {
			this.held = true;
			clearTimeout(this.timer);
			if (this.current) {
				this.again = true;
				this.interrupt.abort();
				await this.current;
			}
			try {
				return await work();
			} finally {
				this.held = false;
				this.continue();
			}
		});
	}

	/** To be called together with storing something the app has added itself */
	noteAdded(path: string): void {
		if (this.current) this.addedMeanwhile.add(path);
	}

	status(): ScanStatus {
		const last = this.db.select().from(scans).orderBy(desc(scans.id)).limit(1).get();
		const available = last?.error !== 'rootUnreachable' && last?.error !== 'rootEmpty';
		return {
			running: this.current !== undefined || this.again,
			progress: this.progress,
			last,
			writable: available && this.writable === true
		};
	}

	stop(): void {
		clearTimeout(this.timer);
		this.stopping.abort();
	}

	private async run(): Promise<void> {
		const startedAt = new Date();
		this.interrupt = new AbortController();
		const signal = AbortSignal.any([this.stopping.signal, this.interrupt.signal]);
		this.addedMeanwhile = new Set();
		await this.checkWritable();
		try {
			const result = await scanLibrary({
				db: this.db,
				root: this.root,
				signal,
				addedMeanwhile: this.addedMeanwhile,
				onProgress: (done, total) => (this.progress = { done, total })
			});
			this.record({
				startedAt,
				finishedAt: new Date(),
				unreadable: result.unreadable,
				unsettled: result.unsettled
			});
			console.log('Scan finished:', JSON.stringify(result));
			await this.emptyExpired();
			await this.updatePreviews(signal);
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

	private async emptyExpired(): Promise<void> {
		if (!this.writable) return;
		try {
			await purgeExpired(this.db, this.root);
		} catch (error) {
			console.error('Emptying the trash failed:', error);
		}
	}

	private async updatePreviews(signal: AbortSignal): Promise<void> {
		const { db, root: modelsDir, dataDir } = this;
		try {
			await takeEmbeddedPreviews({ db, modelsDir, dataDir }, { signal });
			if (!signal.aborted) await removeUnusedPreviews({ db, dataDir });
		} catch (error) {
			if (!signal.aborted) console.error('Updating the previews failed:', error);
		}
	}

	private async checkWritable(): Promise<void> {
		const before = this.writable;
		try {
			await access(this.root, constants.W_OK);
			this.writable = true;
		} catch (error) {
			this.writable = false;
			if (before === false) return;
			const { code } = error as NodeJS.ErrnoException;
			const user = `${process.getuid?.()}:${process.getgid?.()}`;
			console.warn(
				`The app cannot write to the model folder (${code}, running as ${user}). ` +
					'Uploads and all other changes to files are turned off.'
			);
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
