import { and, count, eq, inArray, isNull } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { models, prints } from '../db/schema.ts';

const ofUser = (userId: number, modelId: number) =>
	and(eq(prints.userId, userId), eq(prints.modelId, modelId));

/** Undefined if the user has not printed the model. The date may not be known. */
export const printOf = (
	db: Db,
	userId: number,
	modelId: number
): { date: string | null } | undefined =>
	db.select({ date: prints.date }).from(prints).where(ofUser(userId, modelId)).get();

/** A day as date fields send it. Days that do not exist are refused. */
function isDate(text: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
	const time = Date.parse(text);
	return !Number.isNaN(time) && new Date(time).toISOString().startsWith(text);
}

/** Replaces the previous date, as only the last print counts. Returns false if it is not a date. */
export function savePrint(db: Db, userId: number, modelId: number, input: string): boolean {
	const date = input.trim() || null;
	if (date && !isDate(date)) return false;
	db.insert(prints)
		.values({ userId, modelId, date })
		.onConflictDoUpdate({ target: [prints.userId, prints.modelId], set: { date } })
		.run();
	return true;
}

export function removePrint(db: Db, userId: number, modelId: number): void {
	db.delete(prints).where(ofUser(userId, modelId)).run();
}

/** Those of the models that the user has printed */
export function printedOf(db: Db, userId: number, modelIds: number[]): Set<number> {
	const rows = db
		.select({ id: prints.modelId })
		.from(prints)
		.where(and(eq(prints.userId, userId), inArray(prints.modelId, modelIds)))
		.all();
	return new Set(rows.map(({ id }) => id));
}

/** For each object, how many of its files the user has printed. Missing files do not count. */
export function printedInObjects(db: Db, userId: number, objectIds: number[]): Map<number, number> {
	const rows = db
		.select({ id: models.objectId, count: count() })
		.from(models)
		.innerJoin(prints, eq(prints.modelId, models.id))
		.where(
			and(
				inArray(models.objectId, objectIds),
				isNull(models.missingSince),
				eq(prints.userId, userId)
			)
		)
		.groupBy(models.objectId)
		.all();
	return new Map(rows.map(({ id, count }) => [id!, count]));
}

/** Those of the models that anyone has printed */
export function printedByAnyone(db: Db, modelIds: number[]): number[] {
	return db
		.selectDistinct({ id: prints.modelId })
		.from(prints)
		.where(inArray(prints.modelId, modelIds))
		.all()
		.map(({ id }) => id);
}
