import { eq, sql } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { models, modelTags, tags } from '../db/schema.ts';

/**
 * Applied to what is indexed and to what is searched for. File names from macOS may contain letters
 * and their accents separately. The index itself treats "ü" like "u", but does not know "ß".
 */
export const fold = (text: string) => text.normalize('NFC').replace(/[ßẞ]/g, 'ss');

/** To be called whenever something that can be searched has changed. */
export function indexModel(db: Db, id: number): void {
	const model = db.select().from(models).where(eq(models.id, id)).get()!;
	const names = db
		.select({ name: tags.name })
		.from(modelTags)
		.innerJoin(tags, eq(tags.id, modelTags.tagId))
		.where(eq(modelTags.modelId, id))
		.all()
		.map(({ name }) => name)
		.join('\n');
	const notes = `${model.notes}\n${model.source}`;
	unindexModel(db, id);
	db.run(sql`INSERT INTO models_search (rowid, title, path, tags, notes)
		VALUES (${id}, ${fold(model.title ?? '')}, ${fold(model.path)}, ${fold(names)}, ${fold(notes)})`);
}

/** To be called when a model is deleted. */
export function unindexModel(db: Db, id: number): void {
	db.run(sql`DELETE FROM models_search WHERE rowid = ${id}`);
}

/** Adds what is not in the index yet, above all models from before there was an index. */
export function completeIndex(db: Db): void {
	db.transaction(() => {
		const missing = db
			.select({ id: models.id })
			.from(models)
			.where(sql`${models.id} NOT IN (SELECT rowid FROM models_search)`)
			.all();
		for (const { id } of missing) indexModel(db, id);
	});
}
