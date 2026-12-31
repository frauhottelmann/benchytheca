import { sizeOf, type Mesh } from './mesh.ts';

/** Stores what the browser found out about a file, so that it does not have to do it again. */
export async function saveFindings(checksum: string, mesh: Mesh, preview?: Blob): Promise<void> {
	const [width, depth, height] = sizeOf(mesh).map(String);
	const query = new URLSearchParams({ width, depth, height });
	const response = await fetch(`/previews/${checksum}?${query}`, {
		method: 'PUT',
		headers: { 'Content-Type': preview?.type ?? 'application/octet-stream' },
		body: preview
	});
	if (!response.ok || response.redirected) throw new Error(`Status ${response.status}`);
}
