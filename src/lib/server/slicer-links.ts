import { randomBytes } from 'node:crypto';
import { extname } from 'node:path';

const VALID_MS = 10 * 60_000;

/**
 * Slicers download the file themselves and are not signed in. They get a link with a random key
 * that is valid for one model and a few minutes. Kept in memory, as no link has to survive a
 * restart. A key works more than once, because a slicer may pause a download and go on later.
 */
export class SlicerLinks {
	private readonly links = new Map<string, { modelId: number; expiresAt: number }>();

	create(modelId: number): string {
		for (const [key, { expiresAt }] of this.links) {
			if (expiresAt <= Date.now()) this.links.delete(key);
		}
		const key = randomBytes(32).toString('base64url');
		this.links.set(key, { modelId, expiresAt: Date.now() + VALID_MS });
		return key;
	}

	/** The id of the model, or undefined if the link is not valid (any more) */
	find(key: string): number | undefined {
		const link = this.links.get(key);
		return link && link.expiresAt > Date.now() ? link.modelId : undefined;
	}
}

/**
 * The address that OrcaSlicer registers for itself. It decodes the whole address once and takes
 * the file name from its end, so the name must not contain anything that would need encoding.
 */
export const orcaSlicerLink = (origin: string, key: string, name: string): string =>
	`orcaslicer://open?file=${encodeURIComponent(`${origin}/slicer/${key}/${plainName(name)}`)}`;

/** "Größe 2 (neu).stl" becomes "Grosse_2_neu.stl". */
export function plainName(name: string): string {
	const extension = extname(name);
	const base = name
		.slice(0, name.length - extension.length)
		.replaceAll('ß', 'ss')
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.replace(/[^A-Za-z0-9.-]+/g, '_')
		.replace(/^[._-]+|[._-]+$/g, '');
	return (base || 'model') + extension;
}
