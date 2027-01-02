import { and, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import type { Locale } from '#lib/i18n.ts';
import { nameOf, parentOf, withAncestors } from '#lib/paths.ts';
import type { Db } from '../db/index.ts';
import { contents, folders, models, objects } from '../db/schema.ts';

export interface TreeNode {
	id: number;
	path: string;
	name: string;
	/** Only filled along the way to the current folder */
	children: TreeNode[];
}

export interface ModelEntry {
	id: number;
	/** File name */
	name: string;
	/** The file name unless a title was given */
	title: string;
	format: string;
	size: number;
	missing: boolean;
	/** Address of the preview image, if there is one */
	preview: string | null;
	/** Other places with the same content */
	copies: string[];
	/** The object it belongs to */
	object: { id: number; title: string } | null;
}

export interface FolderView {
	id: number;
	tree: TreeNode[];
	subfolders: TreeNode[];
	models: ModelEntry[];
}

/** Returns undefined when the folder does not exist. */
export function viewFolder(db: Db, path: string, locale: Locale): FolderView | undefined {
	const folder = db.select().from(folders).where(eq(folders.path, path)).get();
	if (!folder) return undefined;

	const collator = new Intl.Collator(locale, { numeric: true });
	const byName = (a: { name: string }, b: { name: string }) => collator.compare(a.name, b.name);

	const open = db
		.select({ id: folders.id })
		.from(folders)
		.where(inArray(folders.path, withAncestors(path)));
	const nodes = new Map<string, TreeNode>([['', { id: 0, path: '', name: '', children: [] }]]);
	const visible = db.select().from(folders).where(inArray(folders.parentId, open)).all();
	for (const { id, path } of visible)
		nodes.set(path, { id, path, name: nameOf(path), children: [] });
	for (const { path } of visible) nodes.get(parentOf(path))!.children.push(nodes.get(path)!);
	for (const { children } of nodes.values()) children.sort(byName);

	const rows = db
		.select()
		.from(models)
		.leftJoin(contents, eq(contents.checksum, models.checksum))
		.leftJoin(objects, eq(objects.id, models.objectId))
		.where(eq(models.folderId, folder.id))
		.all();
	return {
		id: folder.id,
		tree: nodes.get('')!.children,
		subfolders: nodes.get(path)!.children,
		models: rows
			.map(({ models: model, contents, objects: object }) => ({
				id: model.id,
				name: nameOf(model.path),
				title: model.title ?? nameOf(model.path),
				format: model.format,
				size: model.size,
				missing: model.missingSince !== null,
				preview: contents?.preview ? `/previews/${model.checksum}` : null,
				copies: model.missingSince ? [] : findCopies(db, model.checksum, model.path),
				object: object && { id: object.id, title: object.title }
			}))
			.sort((a, b) => collator.compare(a.title, b.title))
	};
}

/** Paths of all models with this content that are not missing */
export function findCopies(db: Db, checksum: string, except?: string): string[] {
	return db
		.select({ path: models.path })
		.from(models)
		.where(and(eq(models.checksum, checksum), isNull(models.missingSince)))
		.orderBy(models.path)
		.all()
		.map(({ path }) => path)
		.filter((path) => path !== except);
}

export function folderExists(db: Db, path: string): boolean {
	return db.select().from(folders).where(eq(folders.path, path)).get() !== undefined;
}

/** Condition for paths in the folder and its subfolders */
export function isBelow(path: SQLiteColumn, folder: string): SQL | undefined {
	if (!folder) return undefined;
	const prefix = `${folder}/`;
	return sql`substr(${path}, 1, length(${prefix})) = ${prefix}`;
}

/** All models in the folder and its subfolders that are not missing */
export function modelPathsBelow(db: Db, folder: string): string[] {
	return db
		.select({ path: models.path })
		.from(models)
		.where(and(isNull(models.missingSince), isBelow(models.path, folder)))
		.orderBy(models.path)
		.all()
		.map(({ path }) => path);
}
