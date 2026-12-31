import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Locale } from '#lib/i18n.ts';
import { nameOf, parentOf, withAncestors } from '#lib/paths.ts';
import type { Db } from '../db/index.ts';
import { contents, folders, models } from '../db/schema.ts';

export interface TreeNode {
	path: string;
	name: string;
	/** Only filled along the way to the current folder */
	children: TreeNode[];
}

export interface ModelEntry {
	id: number;
	name: string;
	format: string;
	size: number;
	missing: boolean;
	/** Address of the preview image, if there is one */
	preview: string | null;
	/** Other places with the same content */
	copies: string[];
}

export interface FolderView {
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
	const nodes = new Map<string, TreeNode>([['', { path: '', name: '', children: [] }]]);
	const visible = db.select().from(folders).where(inArray(folders.parentId, open)).all();
	for (const { path } of visible) nodes.set(path, { path, name: nameOf(path), children: [] });
	for (const { path } of visible) nodes.get(parentOf(path))!.children.push(nodes.get(path)!);
	for (const { children } of nodes.values()) children.sort(byName);

	const rows = db
		.select()
		.from(models)
		.leftJoin(contents, eq(contents.checksum, models.checksum))
		.where(eq(models.folderId, folder.id))
		.all();
	return {
		tree: nodes.get('')!.children,
		subfolders: nodes.get(path)!.children,
		models: rows
			.map(({ models: model, contents }) => ({
				id: model.id,
				name: nameOf(model.path),
				format: model.format,
				size: model.size,
				missing: model.missingSince !== null,
				preview: contents?.preview ? `/previews/${model.checksum}` : null,
				copies: model.missingSince ? [] : findCopies(db, model.checksum, model.path)
			}))
			.sort(byName)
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

/** All models in the folder and its subfolders that are not missing */
export function modelPathsBelow(db: Db, folder: string): string[] {
	const prefix = folder ? `${folder}/` : '';
	return db
		.select({ path: models.path })
		.from(models)
		.where(
			and(
				isNull(models.missingSince),
				sql`substr(${models.path}, 1, length(${prefix})) = ${prefix}`
			)
		)
		.orderBy(models.path)
		.all()
		.map(({ path }) => path);
}
