const de = {
	signIn: 'Anmelden',
	signOut: 'Abmelden',
	password: 'Passwort',
	wrongPassword: 'Das Passwort stimmt nicht.',
	tooManyAttempts: 'Zu viele Fehlversuche. Bitte warte eine Viertelstunde.',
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
	models: 'Models',
	scanningNotReady: 'The app is running. Scanning the model folder follows in the next step.'
};

export const messages = { de, en };
export type Locale = keyof typeof messages;

const FALLBACK: Locale = 'en';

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
		if (Object.hasOwn(messages, language)) return language as Locale;
	}
	return FALLBACK;
}
