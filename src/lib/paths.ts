/** Paths are relative to the model folder and use slashes; the model folder itself is ''. */

export const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')));
export const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** The folder itself and everything above it, starting with '' */
export function withAncestors(path: string): string[] {
	const ancestors = [path];
	while (path) ancestors.unshift((path = parentOf(path)));
	return ancestors;
}

const encode = (path: string) => path.split('/').map(encodeURIComponent).join('/');

export const folderHref = (path: string) => (path ? `/folders/${encode(path)}` : '/folders');
export const uploadHref = (path: string) => `/upload/${encode(path)}`;
export const zipHref = (path: string) => (path ? `/download/${encode(path)}` : '/download');
