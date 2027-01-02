import { eq, sql } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { models, modelTags, notes, tags } from '../db/schema.ts';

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
	unindexModel(db, id);
	db.run(sql`INSERT INTO models_search (rowid, title, path, tags, source)
		VALUES (${id}, ${fold(model.title ?? '')}, ${fold(model.path)}, ${fold(names)}, ${fold(model.source)})`);
}

/** To be called when a model is deleted. */
export function unindexModel(db: Db, id: number): void {
	db.run(sql`DELETE FROM models_search WHERE rowid = ${id}`);
}

/** To be called whenever a note has changed. Deleting one is up to a trigger in the database. */
export function indexNote(db: Db, id: number, text: string): void {
	db.run(sql`DELETE FROM notes_search WHERE rowid = ${id}`);
	db.run(sql`INSERT INTO notes_search (rowid, text) VALUES (${id}, ${fold(text)})`);
}

/** Adds what is not in the index yet, above all after an update that changes the index. */
export function completeIndex(db: Db): void {
	db.transaction(() => {
		const missing = db
			.select({ id: models.id })
			.from(models)
			.where(sql`${models.id} NOT IN (SELECT rowid FROM models_search)`)
			.all();
		for (const { id } of missing) indexModel(db, id);

		const missingNotes = db
			.select()
			.from(notes)
			.where(sql`${notes.id} NOT IN (SELECT rowid FROM notes_search)`)
			.all();
		for (const { id, text } of missingNotes) indexNote(db, id, text);
	});
}
