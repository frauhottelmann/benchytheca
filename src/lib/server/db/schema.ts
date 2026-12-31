import { sql } from 'drizzle-orm';
import {
	index,
	integer,
	primaryKey,
	real,
	sqliteTable,
	text,
	uniqueIndex,
	type AnySQLiteColumn
} from 'drizzle-orm/sqlite-core';

export const sessions = sqliteTable('sessions', {
	/** Keyed hash of the cookie token, see auth.ts. The token itself is never stored. */
	id: text('id').primaryKey(),
	expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull()
});

/** Folders as they are on disk. Paths are relative to the model folder, whose own path is ''. */
export const folders = sqliteTable(
	'folders',
	{
		id: integer('id').primaryKey(),
		path: text('path').notNull(),
		parentId: integer('parent_id').references((): AnySQLiteColumn => folders.id, {
			onDelete: 'cascade'
		})
	},
	(table) => [
		uniqueIndex('folders_path_unique').on(table.path),
		index('folders_parent_idx').on(table.parentId)
	]
);

/** One row per file. The id stays the same when the file moves, so metadata can refer to it. */
export const models = sqliteTable(
	'models',
	{
		id: integer('id').primaryKey(),
		/** Null when the folder of a missing file is gone as well */
		folderId: integer('folder_id').references(() => folders.id, { onDelete: 'set null' }),
		path: text('path').notNull(),
		format: text('format', { enum: ['stl', '3mf', 'step'] }).notNull(),
		size: integer('size').notNull(),
		/** Modification time of the file in whole milliseconds */
		mtime: integer('mtime').notNull(),
		/** SHA-256 of the content */
		checksum: text('checksum').notNull(),
		/** Null as long as the file name serves as the title */
		title: text('title'),
		notes: text('notes').notNull().default(''),
		/** Web address the model comes from, or empty */
		source: text('source').notNull().default(''),
		license: text('license').notNull().default(''),
		missingSince: integer('missing_since', { mode: 'timestamp_ms' }),
		createdAt: integer('created_at', { mode: 'timestamp_ms' })
			.notNull()
			.default(sql`(unixepoch() * 1000)`)
	},
	(table) => [
		uniqueIndex('models_path_unique').on(table.path),
		index('models_folder_idx').on(table.folderId),
		index('models_checksum_idx').on(table.checksum)
	]
);

export const tags = sqliteTable(
	'tags',
	{
		id: integer('id').primaryKey(),
		name: text('name').notNull(),
		/** The name in lower case, so that spelling variants are the same tag */
		key: text('key').notNull()
	},
	(table) => [uniqueIndex('tags_key_unique').on(table.key)]
);

export const modelTags = sqliteTable(
	'model_tags',
	{
		modelId: integer('model_id')
			.notNull()
			.references(() => models.id, { onDelete: 'cascade' }),
		tagId: integer('tag_id')
			.notNull()
			.references(() => tags.id, { onDelete: 'cascade' })
	},
	(table) => [
		primaryKey({ columns: [table.modelId, table.tagId] }),
		index('model_tags_tag_idx').on(table.tagId)
	]
);

/**
 * What is known about the content of files. Copies share it, a moved file keeps it, and a changed
 * file starts anew. The preview image itself is in the data folder, see previews.ts.
 */
export const contents = sqliteTable('contents', {
	checksum: text('checksum').primaryKey(),
	/** Millimetres along X, Y and Z. Null until a browser has opened the file. */
	width: real('width'),
	depth: real('depth'),
	height: real('height'),
	/** Null when there is no preview yet */
	preview: text('preview', { enum: ['png', 'jpeg', 'webp'] })
});

export const scans = sqliteTable('scans', {
	id: integer('id').primaryKey(),
	startedAt: integer('started_at', { mode: 'timestamp_ms' }).notNull(),
	finishedAt: integer('finished_at', { mode: 'timestamp_ms' }).notNull(),
	/** Null when the scan succeeded */
	error: text('error', { enum: ['rootUnreachable', 'rootEmpty', 'unexpected'] }),
	/** Files and folders that could not be read */
	unreadable: integer('unreadable').notNull().default(0),
	/** Files that were still being written */
	unsettled: integer('unsettled').notNull().default(0)
});
