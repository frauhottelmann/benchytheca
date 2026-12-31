import { and, eq, isNotNull } from 'drizzle-orm';
import { nameOf, parentOf, withAncestors } from '#lib/paths.ts';
import type { Db } from '../db/index.ts';
import { folders, models } from '../db/schema.ts';
import { indexModel } from './search-index.ts';
import { formatOf, type FileStats } from './walk.ts';

/** Records the folder and everything above it. Returns its id. */
export function storeFolder(db: Db, path: string): number {
	return db.transaction((tx) => {
		let parentId: number | null = null;
		for (const folder of withAncestors(path)) {
			const known = tx.select().from(folders).where(eq(folders.path, folder)).get();
			parentId = (known ?? tx.insert(folders).values({ path: folder, parentId }).returning().get())
				.id;
		}
		return parentId!;
	});
}

/** Records a file. One that is missing and has the same content is taken to have moved here. */
export function storeModel(
	db: Db,
	folderId: number,
	path: string,
	stats: FileStats,
	checksum: string
): 'added' | 'moved' | 'changed' | 'touched' {
	const values = {
		...stats,
		path,
		checksum,
		folderId,
		format: formatOf(path)!,
		missingSince: null
	};
	return db.transaction((tx) => {
		const known = tx.select().from(models).where(eq(models.path, path)).get();
		if (known) {
			tx.update(models).set(values).where(eq(models.id, known.id)).run();
			return known.checksum === checksum ? 'touched' : 'changed';
		}

		const candidates = tx
			.select()
			.from(models)
			.where(and(eq(models.checksum, checksum), isNotNull(models.missingSince)))
			.orderBy(models.missingSince)
			.all();
		const moved =
			candidates.findLast((model) => nameOf(model.path) === nameOf(path)) ?? candidates.at(-1);
		if (moved) {
			tx.update(models).set(values).where(eq(models.id, moved.id)).run();
			indexModel(db, moved.id);
			return 'moved';
		}

		const { id } = tx.insert(models).values(values).returning().get();
		indexModel(db, id);
		return 'added';
	});
}
