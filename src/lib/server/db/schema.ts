import { sql } from 'drizzle-orm';
import {
	check,
	index,
	integer,
	primaryKey,
	real,
	sqliteTable,
	text,
	uniqueIndex,
	type AnySQLiteColumn
} from 'drizzle-orm/sqlite-core';

export const users = sqliteTable(
	'users',
	{
		id: integer('id').primaryKey(),
		name: text('name').notNull(),
		/** The name in lower case, so that two users cannot be mixed up */
		key: text('key').notNull(),
		role: text('role', { enum: ['viewer', 'editor', 'admin'] }).notNull(),
		/** See password.ts. Empty for the first admin until the app has started once. */
		passwordHash: text('password_hash').notNull(),
		/** The password was given out by someone else and has to be replaced */
		mustChangePassword: integer('must_change_password', { mode: 'boolean' })
			.notNull()
			.default(false),
		/** Set from the start of the setup, but only asked for once it is enabled */
		totpSecret: text('totp_secret'),
		totpEnabled: integer('totp_enabled', { mode: 'boolean' }).notNull().default(false),
		/** Time step of the last code that was accepted, as each code works only once */
		totpStep: integer('totp_step').notNull().default(0),
		createdAt: integer('created_at', { mode: 'timestamp_ms' })
			.notNull()
			.default(sql`(unixepoch() * 1000)`)
	},
	(table) => [uniqueIndex('users_key_unique').on(table.key)]
);

/** Those that have not been used yet */
export const recoveryCodes = sqliteTable(
	'recovery_codes',
	{
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		hash: text('hash').notNull()
	},
	(table) => [primaryKey({ columns: [table.userId, table.hash] })]
);

export const sessions = sqliteTable(
	'sessions',
	{
		/** Hash of the cookie token. The token itself is never stored. */
		id: text('id').primaryKey(),
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull()
	},
	(table) => [index('sessions_user_idx').on(table.userId)]
);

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
		/** Web address the model comes from, or empty */
		source: text('source').notNull().default(''),
		license: text('license').notNull().default(''),
		/** Also set for files in the trash, so that everything treats them as gone */
		missingSince: integer('missing_since', { mode: 'timestamp_ms' }),
		/** Set while the file is in the trash. The path then leads there. */
		trashId: integer('trash_id').references(() => trash.id, { onDelete: 'set null' }),
		objectId: integer('object_id').references((): AnySQLiteColumn => objects.id, {
			onDelete: 'set null'
		}),
		createdAt: integer('created_at', { mode: 'timestamp_ms' })
			.notNull()
			.default(sql`(unixepoch() * 1000)`)
	},
	(table) => [
		// Another file may have taken the place of a missing one
		uniqueIndex('models_present_path_unique')
			.on(table.path)
			.where(sql`${table.missingSince} IS NULL`),
		index('models_path_idx').on(table.path),
		index('models_trash_idx').on(table.trashId),
		index('models_object_idx').on(table.objectId),
		index('models_folder_idx').on(table.folderId),
		index('models_checksum_idx').on(table.checksum)
	]
);

/** Groups of files that belong together. Each has at least one model, see objects.ts. */
export const objects = sqliteTable('objects', {
	id: integer('id').primaryKey(),
	title: text('title').notNull(),
	source: text('source').notNull().default(''),
	license: text('license').notNull().default(''),
	/** The model whose preview represents the object. Without one, the first that has a preview. */
	coverId: integer('cover_id').references(() => models.id, { onDelete: 'set null' })
});

/** Files and folders that were deleted in the app and can be restored, see trash.ts */
export const trash = sqliteTable('trash', {
	id: integer('id').primaryKey(),
	kind: text('kind', { enum: ['file', 'folder'] }).notNull(),
	/** Where it was before */
	path: text('path').notNull(),
	/** Name of the folder inside the trash that contains it */
	location: text('location').notNull(),
	/** Null when the user has been removed */
	userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
	deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }).notNull()
});

/** Personal notes of a user on a model. Empty ones are not stored. */
export const notes = sqliteTable(
	'notes',
	{
		/** Also the rowid in the search index */
		id: integer('id').primaryKey(),
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		modelId: integer('model_id')
			.notNull()
			.references(() => models.id, { onDelete: 'cascade' }),
		text: text('text').notNull()
	},
	(table) => [
		uniqueIndex('notes_user_model_unique').on(table.userId, table.modelId),
		index('notes_model_idx').on(table.modelId)
	]
);

/** Personal notes of a user on an object, like those on models */
export const objectNotes = sqliteTable(
	'object_notes',
	{
		/** Also the rowid in the search index */
		id: integer('id').primaryKey(),
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		objectId: integer('object_id')
			.notNull()
			.references(() => objects.id, { onDelete: 'cascade' }),
		text: text('text').notNull()
	},
	(table) => [
		uniqueIndex('object_notes_user_object_unique').on(table.userId, table.objectId),
		index('object_notes_object_idx').on(table.objectId)
	]
);

/** Personal lists of models and objects */
export const collections = sqliteTable(
	'collections',
	{
		id: integer('id').primaryKey(),
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		/** The name in lower case, as a user cannot tell two lists of the same name apart */
		key: text('key').notNull(),
		description: text('description').notNull().default('')
	},
	(table) => [uniqueIndex('collections_user_key_unique').on(table.userId, table.key)]
);

/** Each row is either a model or an object. */
export const collectionItems = sqliteTable(
	'collection_items',
	{
		id: integer('id').primaryKey(),
		collectionId: integer('collection_id')
			.notNull()
			.references(() => collections.id, { onDelete: 'cascade' }),
		modelId: integer('model_id').references(() => models.id, { onDelete: 'cascade' }),
		objectId: integer('object_id').references(() => objects.id, { onDelete: 'cascade' })
	},
	(table) => [
		uniqueIndex('collection_items_model_unique').on(table.collectionId, table.modelId),
		uniqueIndex('collection_items_object_unique').on(table.collectionId, table.objectId),
		index('collection_items_model_idx').on(table.modelId),
		index('collection_items_object_idx').on(table.objectId),
		check('collection_items_one', sql`(${table.modelId} IS NULL) <> (${table.objectId} IS NULL)`)
	]
);

/** Models that a user has printed. Only the last time counts. */
export const prints = sqliteTable(
	'prints',
	{
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		modelId: integer('model_id')
			.notNull()
			.references(() => models.id, { onDelete: 'cascade' }),
		/** A day without time and time zone, such as 2026-03-14. Null if it is not known. */
		date: text('date')
	},
	(table) => [
		primaryKey({ columns: [table.userId, table.modelId] }),
		index('prints_model_idx').on(table.modelId)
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

export const objectTags = sqliteTable(
	'object_tags',
	{
		objectId: integer('object_id')
			.notNull()
			.references(() => objects.id, { onDelete: 'cascade' }),
		tagId: integer('tag_id')
			.notNull()
			.references(() => tags.id, { onDelete: 'cascade' })
	},
	(table) => [
		primaryKey({ columns: [table.objectId, table.tagId] }),
		index('object_tags_tag_idx').on(table.tagId)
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
