import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { notes, objectNotes } from '../db/schema.ts';
import { indexNote, indexObjectNote } from './search-index.ts';

const MAX_NOTES = 20_000;

/** Undefined if the text is too long */
function clean(input: string): string | undefined {
	// Forms send line breaks as CRLF
	const text = input.replaceAll('\r\n', '\n').normalize('NFC').trim();
	return text.length > MAX_NOTES ? undefined : text;
}

const ofUser = (userId: number, modelId: number) =>
	and(eq(notes.userId, userId), eq(notes.modelId, modelId));

export const notesOf = (db: Db, userId: number, modelId: number): string =>
	db.select().from(notes).where(ofUser(userId, modelId)).get()?.text ?? '';

/** Returns false if the text is too long. */
export function saveNotes(db: Db, userId: number, modelId: number, input: string): boolean {
	const text = clean(input);
	if (text === undefined) return false;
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

const onObject = (userId: number, objectId: number) =>
	and(eq(objectNotes.userId, userId), eq(objectNotes.objectId, objectId));

export const objectNotesOf = (db: Db, userId: number, objectId: number): string =>
	db.select().from(objectNotes).where(onObject(userId, objectId)).get()?.text ?? '';

/** Returns false if the text is too long. */
export function saveObjectNotes(db: Db, userId: number, objectId: number, input: string): boolean {
	const text = clean(input);
	if (text === undefined) return false;
	db.transaction(() => {
		if (!text) {
			db.delete(objectNotes).where(onObject(userId, objectId)).run();
			return;
		}
		const { id } = db
			.insert(objectNotes)
			.values({ userId, objectId, text })
			.onConflictDoUpdate({
				target: [objectNotes.userId, objectNotes.objectId],
				set: { text }
			})
			.returning({ id: objectNotes.id })
			.get();
		indexObjectNote(db, id, text);
	});
	return true;
}
