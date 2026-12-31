const de = {
	signIn: 'Anmelden',
	signOut: 'Abmelden',
	password: 'Passwort',
	wrongPassword: 'Das Passwort stimmt nicht.',
	tooManyAttempts: 'Zu viele Fehlversuche. Bitte warte eine Viertelstunde.',
	language: 'Sprache',
	automatic: 'Automatisch',
	models: 'Modelle',
	folders: 'Ordner',
	emptyFolder: 'In diesem Ordner sind keine Modelle.',
	name: 'Name',
	format: 'Format',
	size: 'Größe',
	download: 'Herunterladen',
	downloadFolder: 'Ordner als ZIP herunterladen',
	missing: 'Fehlt',
	alsoIn: 'Gleicher Inhalt:',
	scanNow: 'Jetzt einlesen',
	scanStarting: 'Ordner wird durchsucht …',
	scanProgress: (done: number, total: number) => `Dateien werden gelesen: ${done} von ${total}`,
	lastScan: (when: string) => `Zuletzt eingelesen: ${when}`,
	unreadable: (n: number) =>
		n === 1
			? 'Eine Datei oder ein Ordner war nicht lesbar. Details stehen im Log.'
			: `${n} Dateien oder Ordner waren nicht lesbar. Details stehen im Log.`,
	unsettled: (n: number) =>
		n === 1
			? 'Eine Datei wurde gerade noch geschrieben und kommt beim nächsten Einlesen dazu.'
			: `${n} Dateien wurden gerade noch geschrieben und kommen beim nächsten Einlesen dazu.`,
	scanErrors: {
		rootUnreachable:
			'Der Modellordner ist nicht erreichbar. Die Modelle zeigen den letzten bekannten Stand.',
		rootEmpty:
			'Der Modellordner ist leer, obwohl schon Modelle bekannt sind. Ist das Laufwerk eingebunden? Es wurde nichts geändert.',
		unexpected: 'Beim Einlesen ist ein Fehler aufgetreten. Details stehen im Log.'
	},
	newFolder: 'Neuer Ordner',
	create: 'Anlegen',
	upload: 'Modelle hochladen',
	uploadHint: 'oder Dateien hierher ziehen (STL, 3MF, STEP)',
	uploadNeedsScript: 'Zum Hochladen muss JavaScript eingeschaltet sein.',
	uploads: 'Uploads',
	uploadWaiting: 'Wartet …',
	uploadRunning: 'Wird hochgeladen …',
	uploadChecking: 'Wird geprüft …',
	uploadDone: 'Gespeichert',
	uploadRenamed: 'Unter diesem Namen speichern',
	uploadAnyway: 'Trotzdem speichern',
	newName: 'Neuer Name',
	cancel: 'Abbrechen',
	dismiss: 'Ausblenden',
	tryAgain: 'Erneut versuchen',
	addErrors: {
		format: 'Nur STL-, 3MF- und STEP-Dateien können hochgeladen werden.',
		empty: 'Die Datei ist leer.',
		tooLarge: 'Die Datei ist größer als erlaubt.',
		exists: 'Diesen Namen gibt es hier schon. Es wurde nichts überschrieben.',
		duplicate: 'Diese Datei ist schon vorhanden und wurde nicht noch einmal gespeichert:',
		invalidName: 'Dieser Name ist nicht möglich. Er darf nicht mit einem Punkt beginnen.',
		folderGone: 'Diesen Ordner gibt es nicht mehr.',
		notWritable: 'Die App darf in diesen Ordner nicht schreiben.',
		noSpace: 'Der Speicherplatz reicht nicht aus.',
		unavailable:
			'Der Modellordner ist leer, obwohl schon Modelle bekannt sind. Ist das Laufwerk eingebunden?',
		incomplete: 'Die Datei ist nicht vollständig angekommen.',
		connection: 'Die Verbindung wurde unterbrochen, oder die Datei ist nicht lesbar.',
		signedOut: 'Du bist nicht mehr angemeldet. Bitte lade die Seite neu.',
		unexpected: 'Etwas ist schiefgelaufen. Details stehen im Log.'
	},
	notFound: 'Diese Seite gibt es nicht.',
	somethingWrong: 'Etwas ist schiefgelaufen.',
	backToStart: 'Zur Übersicht'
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
	folders: 'Folders',
	emptyFolder: 'There are no models in this folder.',
	name: 'Name',
	format: 'Format',
	size: 'Size',
	download: 'Download',
	downloadFolder: 'Download folder as ZIP',
	missing: 'Missing',
	alsoIn: 'Same content:',
	scanNow: 'Scan now',
	scanStarting: 'Looking through the folder …',
	scanProgress: (done, total) => `Reading files: ${done} of ${total}`,
	lastScan: (when) => `Last scan: ${when}`,
	unreadable: (n) =>
		n === 1
			? 'One file or folder could not be read. See the log for details.'
			: `${n} files or folders could not be read. See the log for details.`,
	unsettled: (n) =>
		n === 1
			? 'One file was still being written and will be added by the next scan.'
			: `${n} files were still being written and will be added by the next scan.`,
	scanErrors: {
		rootUnreachable: 'The model folder cannot be reached. The models show the last known state.',
		rootEmpty:
			'The model folder is empty although models are known. Is the drive mounted? Nothing was changed.',
		unexpected: 'Scanning failed. See the log for details.'
	},
	newFolder: 'New folder',
	create: 'Create',
	upload: 'Upload models',
	uploadHint: 'or drop files here (STL, 3MF, STEP)',
	uploadNeedsScript: 'Uploading requires JavaScript.',
	uploads: 'Uploads',
	uploadWaiting: 'Waiting …',
	uploadRunning: 'Uploading …',
	uploadChecking: 'Checking …',
	uploadDone: 'Saved',
	uploadRenamed: 'Save under this name',
	uploadAnyway: 'Save anyway',
	newName: 'New name',
	cancel: 'Cancel',
	dismiss: 'Dismiss',
	tryAgain: 'Try again',
	addErrors: {
		format: 'Only STL, 3MF and STEP files can be uploaded.',
		empty: 'The file is empty.',
		tooLarge: 'The file is larger than allowed.',
		exists: 'This name is already taken here. Nothing was overwritten.',
		duplicate: 'This file is already in the library and was not saved again:',
		invalidName: 'This name is not possible. It must not start with a dot.',
		folderGone: 'This folder no longer exists.',
		notWritable: 'The app is not allowed to write to this folder.',
		noSpace: 'There is not enough storage space.',
		unavailable: 'The model folder is empty although models are known. Is the drive mounted?',
		incomplete: 'The file did not arrive completely.',
		connection: 'The connection was interrupted, or the file cannot be read.',
		signedOut: 'You are no longer signed in. Please reload the page.',
		unexpected: 'Something went wrong. See the log for details.'
	},
	notFound: 'This page does not exist.',
	somethingWrong: 'Something went wrong.',
	backToStart: 'Back to the start'
};

export type UploadErrorCode = keyof Messages['addErrors'];
/** Those the server reports, the others arise in the browser */
export type AddErrorCode = Exclude<UploadErrorCode, 'connection' | 'signedOut' | 'unexpected'>;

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
