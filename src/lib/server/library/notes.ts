import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { notes } from '../db/schema.ts';
import { indexNote } from './search-index.ts';

const MAX_NOTES = 20_000;

const ofUser = (userId: number, modelId: number) =>
	and(eq(notes.userId, userId), eq(notes.modelId, modelId));

export const notesOf = (db: Db, userId: number, modelId: number): string =>
	db.select().from(notes).where(ofUser(userId, modelId)).get()?.text ?? '';

/** Returns false if the text is too long. */
export function saveNotes(db: Db, userId: number, modelId: number, input: string): boolean {
	// Forms send line breaks as CRLF
	const text = input.replaceAll('\r\n', '\n').normalize('NFC').trim();
	if (text.length > MAX_NOTES) return false;
	db.transaction(() => {
		if (!text) {
			db.delete(notes).where(ofUser(userId, modelId)).run();
			return;
		}
		const { id } = db
			.insert(notes)
			.values({ userId, modelId, text })
			.onConflictDoUpdate({ target: [notes.userId, notes.modelId], set: { text } })
			.returning({ id: notes.id })
			.get();
		indexNote(db, id, text);
	});
	return true;
}

/** Those of the models that anyone has notes on */
export function withNotes(db: Db, modelIds: number[]): Set<number> {
	const rows = db
		.selectDistinct({ id: notes.modelId })
		.from(notes)
		.where(inArray(notes.modelId, modelIds))
		.all();
	return new Set(rows.map(({ id }) => id));
}
