import { accessSync, constants, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { ConfigError } from '../config.ts';
import { backUpBeforeUpdate } from './backup.ts';
import * as schema from './schema.ts';

export type Db = ReturnType<typeof openDb>;

/**
 * Opens the database in `dataDir`, creating it if needed, and applies pending migrations. An
 * existing database is backed up before that.
 */
export function openDb(dataDir: string) {
	try {
		mkdirSync(dataDir, { recursive: true });
		accessSync(dataDir, constants.R_OK | constants.W_OK | constants.X_OK);
	} catch (cause) {
		const user = `${process.getuid?.()}:${process.getgid?.()}`;
		throw new ConfigError(
			`The data folder ${dataDir} is not writable. The app runs as user ${user}.`,
			{ cause }
		);
	}
	const client = new Database(join(dataDir, 'benchytheca.db'));
	client.pragma('journal_mode = WAL');
	client.pragma('foreign_keys = ON');
	const db = drizzle(client, { schema });
	const migrations = { migrationsFolder: resolve('drizzle') };
	try {
		const newest = Math.max(...readMigrationFiles(migrations).map((file) => file.folderMillis));
		backUpBeforeUpdate(client, dataDir, newest);
		migrate(db, migrations);
	} catch (error) {
		client.close();
		throw error;
	}
	return db;
}
