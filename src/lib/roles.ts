/** Each role may do everything the ones before it may. */
export const ROLES = ['viewer', 'editor', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role);

export const atLeast = (role: Role, needed: Role): boolean =>
	ROLES.indexOf(role) >= ROLES.indexOf(needed);

/** Message of the error for something the role does not allow */
export const FORBIDDEN = 'Not allowed';
