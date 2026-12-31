import { text } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { app } from '#lib/server/app.ts';

export function GET() {
	app().db.get(sql`select 1`);
	return text('ok');
}
