import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { Auth } from '../auth.ts';
import { parseSearch } from '../../search.ts';
import { notesOf } from '../library/notes.ts';
import { completeIndex } from '../library/search-index.ts';
import { search } from '../library/search.ts';
import { prepareFirstAdmin } from '../users.ts';
import { openDb } from './index.ts';

let dir: string;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'benchytheca-'));
});

afterEach(() => rmSync(dir, { recursive: true }));

/** Creates a database as the version with the first migrations left it */
function oldDatabase(migrations: number, content: string): void {
	const folder = join(dir, 'drizzle');
	cpSync('drizzle', folder, { recursive: true });
	const journalFile = join(folder, 'meta/_journal.json');
	const journal = JSON.parse(readFileSync(journalFile, 'utf8'));
	journal.entries.length = migrations;
	writeFileSync(journalFile, JSON.stringify(journal));
	mkdirSync(join(dir, 'data'));
	const client = new Database(join(dir, 'data/benchytheca.db'));
	migrate(drizzle(client), { migrationsFolder: folder });
	client.exec(content);
	client.close();
}

it('hands the notes from before there were users to the first admin', async () => {
	oldDatabase(
		5,
		`INSERT INTO sessions VALUES ('alt', 9999999999999);
		INSERT INTO folders (id, path) VALUES (1, '');
		INSERT INTO models (id, folder_id, path, format, size, mtime, checksum, title, notes) VALUES
			(7, 1, 'a.stl', 'stl', 1, 1, 'a', 'Vase', 'Mit Stützen'),
			(8, 1, 'b.stl', 'stl', 1, 1, 'b', NULL, '');
		INSERT INTO models_search (rowid, title, path, tags, notes) VALUES (7, 'Vase', 'a.stl', '', '');`
	);
	const db = openDb(join(dir, 'data'));
	await prepareFirstAdmin(db, 'wie bisher');
	completeIndex(db);

	expect(await new Auth(db).signIn('admin', 'wie bisher', '')).toHaveProperty('token');
	expect(notesOf(db, 1, 7)).toBe('Mit Stützen');
	expect(notesOf(db, 1, 8)).toBe('');
	const find = (text: string) =>
		search(db, parseSearch(new URLSearchParams({ q: text })), 'de', 1).entries.map(({ id }) => id);
	expect(find('stützen vase')).toEqual([7]);
	expect(find('b.stl')).toEqual([8]);
	db.$client.close();
});
