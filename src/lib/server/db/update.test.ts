import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	utimesSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Auth } from '../auth.ts';
import { ConfigError } from '../config.ts';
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

describe('backup before an update', () => {
	const FOLDER = "INSERT INTO folders (id, path) VALUES (1, 'Vasen');";
	const data = (...path: string[]) => join(dir, 'data', ...path);

	function read(file: string, query: string): unknown[] {
		const client = new Database(file, { readonly: true });
		try {
			return client.prepare(query).pluck().all();
		} finally {
			client.close();
		}
	}

	it('keeps the database as it was, and the copy can be restored', () => {
		oldDatabase(5, FOLDER);
		openDb(data()).$client.close();

		expect(readdirSync(data('backups'))).toEqual(['benchytheca-schema-5.db']);
		const copy = data('backups/benchytheca-schema-5.db');
		expect(read(copy, 'PRAGMA integrity_check')).toEqual(['ok']);
		expect(read(copy, 'SELECT path FROM folders')).toEqual(['Vasen']);
		expect(read(copy, 'SELECT count(*) FROM __drizzle_migrations')).toEqual([5]);
		expect(read(copy, "SELECT name FROM sqlite_schema WHERE name = 'users'")).toEqual([]);

		cpSync(copy, data('benchytheca.db'));
		const db = openDb(data());
		expect(db.$client.prepare('SELECT path FROM folders').pluck().all()).toEqual(['Vasen']);
		db.$client.close();
	});

	it('includes changes that are still in the write-ahead log', () => {
		oldDatabase(5, '');
		const running = new Database(data('benchytheca.db'));
		running.pragma('journal_mode = WAL');
		running.exec(FOLDER);
		openDb(data()).$client.close();
		running.close();
		expect(read(data('backups/benchytheca-schema-5.db'), 'SELECT path FROM folders')).toEqual([
			'Vasen'
		]);
	});

	it('is not made for a new or an unchanged database', () => {
		openDb(data()).$client.close();
		openDb(data()).$client.close();
		expect(existsSync(data('backups'))).toBe(false);
	});

	it('keeps the three newest copies and all other files', () => {
		oldDatabase(5, '');
		mkdirSync(data('backups'));
		const add = (name: string, day: number) => {
			writeFileSync(data('backups', name), '');
			utimesSync(data('backups', name), day * 86_400, day * 86_400);
		};
		add('my-copy.db', 1);
		add('benchytheca-schema-9.db', 2);
		add('benchytheca-schema-3.db', 3);
		add('benchytheca-schema-4.db', 4);
		openDb(data()).$client.close();
		expect(readdirSync(data('backups')).sort()).toEqual([
			'benchytheca-schema-3.db',
			'benchytheca-schema-4.db',
			'benchytheca-schema-5.db',
			'my-copy.db'
		]);
	});

	it('leaves the database unchanged if the copy fails', () => {
		oldDatabase(5, FOLDER);
		writeFileSync(data('backups'), 'not a folder');
		expect(() => openDb(data())).toThrow(ConfigError);
		expect(read(data('benchytheca.db'), 'SELECT count(*) FROM __drizzle_migrations')).toEqual([5]);
	});
});
