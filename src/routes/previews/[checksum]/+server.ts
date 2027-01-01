import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { app } from '#lib/server/app.ts';
import { models } from '#lib/server/db/schema.ts';
import {
	imageFormatOf,
	readPreview,
	storePreview,
	storeSize
} from '#lib/server/library/previews.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	const preview = await readPreview(app(), params.checksum);
	if (!preview) error(404);
	return new Response(preview.image, {
		headers: {
			'Content-Type': preview.type,
			// The address changes together with the content
			'Cache-Control': 'private, max-age=31536000, immutable'
		}
	});
};

/** Takes the dimensions and optionally an image from a browser that has opened the model. */
export const PUT: RequestHandler = async ({ params, request, url }) => {
	const { checksum } = params;
	const { db } = app();
	if (!db.select().from(models).where(eq(models.checksum, checksum)).get()) error(404);

	const read = (name: string) => {
		const value = Number(url.searchParams.get(name) || NaN);
		if (!(value >= 0 && value < Infinity)) error(400);
		return value;
	};
	const size = { width: read('width'), depth: read('depth'), height: read('height') };
	const image = new Uint8Array(await request.arrayBuffer());
	if (image.length && !imageFormatOf(image)) error(415);

	storeSize(db, checksum, size);
	if (image.length) await storePreview(app(), checksum, image);
	return new Response(null, { status: 204 });
};
