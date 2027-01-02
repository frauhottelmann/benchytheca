import type { Locale } from '#lib/i18n.ts';
import type { SessionUser } from '#lib/server/auth.ts';

declare global {
	namespace App {
		interface Locals {
			/** Null when nobody is signed in */
			user: SessionUser | null;
			locale: Locale;
			/** The language picked by hand, null when it follows the browser */
			chosenLocale: Locale | null;
		}
	}
}
