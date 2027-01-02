import {
	closeSync,
	fsyncSync,
	mkdirSync,
	openSync,
	readdirSync,
	renameSync,
	rmSync,
	statSync
} from 'node:fs';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { ConfigError } from '../config.ts';

/** Backups kept in the data folder, including the newest one */
const KEPT = 3;

const BACKUP_NAME = /^benchytheca-schema-\d+\.db$/;

/** The migrations already applied, or undefined if the database is new. */
function appliedMigrations(client: Database.Database) {
	const exists = client
		.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = '__drizzle_migrations'")
		.get();
	if (!exists) return undefined;
	const { count, last } = client
		.prepare('SELECT count(*) AS count, max(created_at) AS last FROM __drizzle_migrations')
		.get() as { count: number; last: number | null };
	return last === null ? undefined : { count, last: Number(last) };
}

/**
 * Copies the database to the folder `backups` if the newest migration, created at `newest`, has
 * not been applied to it yet. Without a copy there is no update, so a failure is thrown.
 */
export function backUpBeforeUpdate(
	client: Database.Database,
	dataDir: string,
	newest: number
): void {
	const applied = appliedMigrations(client);
	if (!applied || applied.last >= newest) return;

	const folder = join(dataDir, 'backups');
	// Without a time in the name, an update that fails at every restart does not fill the drive
	const name = `benchytheca-schema-${applied.count}.db`;
	const file = join(folder, name);
	const unfinished = `${file}.tmp`;
	try {
		mkdirSync(folder, { recursive: true });
		rmSync(unfinished, { force: true });
		// Unlike a copy of the file, this includes changes that are still in the write-ahead log
		client.prepare('VACUUM INTO ?').run(unfinished);
		sync(unfinished);
		renameSync(unfinished, file);
		sync(folder);
	} catch (cause) {
		try {
			rmSync(unfinished, { force: true });
		} catch {
			// The reason above matters more
		}
		throw new ConfigError(
			`The database could not be backed up to ${file} before the update, so it was not changed: ${(cause as Error).message}`,
			{ cause }
		);
	}
	console.log(`Database backed up to ${file} before the update.`);
	removeOldBackups(folder, name);
}

/** SQLite leaves it to the system when the copy reaches the drive. */
function sync(path: string): void {
	const descriptor = openSync(path, 'r');
	try {
		fsyncSync(descriptor);
	} finally {
		closeSync(descriptor);
	}
}

function removeOldBackups(folder: string, newest: string): void {
	try {
		const older = readdirSync(folder)
			.filter((name) => BACKUP_NAME.test(name) && name !== newest)
			.map((name) => ({ name, time: statSync(join(folder, name)).mtimeMs }))
			.sort((a, b) => b.time - a.time);
		for (const { name } of older.slice(KEPT - 1)) rmSync(join(folder, name));
	} catch (error) {
		console.warn('Could not remove old backups of the database:', error);
	}
}
