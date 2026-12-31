const de = {
	signIn: 'Anmelden',
	signOut: 'Abmelden',
	password: 'Passwort',
	wrongPassword: 'Das Passwort stimmt nicht.',
	tooManyAttempts: 'Zu viele Fehlversuche. Bitte warte eine Viertelstunde.',
	language: 'Sprache',
	automatic: 'Automatisch',
	models: 'Modelle',
	scanningNotReady: 'Die App läuft. Das Einlesen des Modellordners folgt im nächsten Schritt.'
};

/** German defines the keys; the type makes a missing translation a compile error. */
export type Messages = typeof de;

const en: Messages = {
	signIn: 'Sign in',
	signOut: 'Sign out',
	password: 'Password',
	wrongPassword: 'The password is incorrect.',
	tooManyAttempts: 'Too many failed attempts. Please wait 15 minutes.',
	language: 'Language',
	automatic: 'Automatic',
	models: 'Models',
	scanningNotReady: 'The app is running. Scanning the model folder follows in the next step.'
};

export const messages = { de, en };
export type Locale = keyof typeof messages;

export const LOCALE_COOKIE = 'locale';
const FALLBACK: Locale = 'en';

export function isLocale(value: unknown): value is Locale {
	return typeof value === 'string' && Object.hasOwn(messages, value);
}

/** Picks the best supported language from an Accept-Language header. */
export function pickLocale(acceptLanguage: string | null): Locale {
	const wanted = (acceptLanguage ?? '')
		.split(',')
		.map((entry) => {
			const [tag, ...params] = entry
				.trim()
				.toLowerCase()
				.split(/\s*;\s*/);
			const q = params.find((param) => param.startsWith('q='));
			return { language: tag.split('-')[0], quality: q ? Number(q.slice(2)) : 1 };
		})
		.filter(({ quality }) => quality > 0)
		.sort((a, b) => b.quality - a.quality);

	for (const { language } of wanted) {
		if (isLocale(language)) return language;
	}
	return FALLBACK;
}
