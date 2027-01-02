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
	dimensions: 'Maße (B × T × H)',
	unknownYet: 'Noch nicht bekannt',
	missingModel: (folder: string) => `Diese Datei fehlt. Zuletzt war sie hier: ${folder}`,
	viewerLabel: (name: string) =>
		`3D-Ansicht von ${name}. Pfeiltasten drehen, Plus und Minus ändern die Größe.`,
	viewerNeedsScript: 'Für die 3D-Ansicht muss JavaScript eingeschaltet sein.',
	open3d: '3D-Ansicht laden',
	resetView: 'Ansicht zurücksetzen',
	loadingModel: 'Modell wird geladen …',
	convertingModel: 'Modell wird umgewandelt …',
	largeFile: (size: string) => `Diese Datei ist groß (${size}). Das Laden kann dauern.`,
	viewerErrors: {
		damaged: 'Diese Datei lässt sich nicht anzeigen. Du kannst sie trotzdem herunterladen.',
		connection: 'Das Modell konnte nicht geladen werden.',
		signedOut: 'Du bist nicht mehr angemeldet. Bitte lade die Seite neu.',
		stepUnsupported: 'Dieser Browser ist zu alt, um STEP-Dateien anzuzeigen.',
		noWebGl: 'Dieser Browser kann hier keine 3D-Grafik anzeigen.'
	},
	preview: 'Vorschau',
	previewsMissing: (n: number) =>
		n === 1
			? 'Ein Modell hat noch kein Vorschaubild.'
			: `${n} Modelle haben noch kein Vorschaubild.`,
	previewsGenerate: 'Vorschaubilder erzeugen',
	previewsProgress: (done: number, total: number) => `Vorschaubilder: ${done} von ${total}`,
	previewsFailed: (n: number) =>
		n === 1 ? 'Eine Datei ließ sich nicht anzeigen.' : `${n} Dateien ließen sich nicht anzeigen.`,
	previewsStopped: 'Das Erzeugen wurde unterbrochen.',
	stop: 'Anhalten',
	licenses: 'Lizenzen',
	allModels: 'Alle Modelle',
	mainMenu: 'Hauptmenü',
	search: 'Suchen',
	searchTerm: 'Suchbegriff',
	searchIn: 'Suchen in',
	everywhere: 'Überall',
	withSubfolders: (folder: string) => `${folder} mit Unterordnern`,
	asGallery: 'Als Galerie mit Unterordnern',
	allFormats: 'Alle Formate',
	sortBy: 'Sortieren nach',
	sorts: { relevance: 'Relevanz', newest: 'Neueste zuerst', name: 'Name', size: 'Größe' },
	apply: 'Anwenden',
	resetFilters: 'Filter zurücksetzen',
	found: (n: number) => (n === 1 ? 'Ein Modell' : `${n} Modelle`),
	nothingFound: 'Keine passenden Modelle.',
	pages: 'Seiten',
	pageOf: (page: number, pages: number) => `Seite ${page} von ${pages}`,
	previousPage: 'Zurück',
	nextPage: 'Weiter',
	edit: 'Bearbeiten',
	save: 'Speichern',
	title: 'Titel',
	notes: 'Notizen',
	source: 'Quelle',
	sourceHint: 'Webadresse, zum Beispiel von Printables oder MakerWorld',
	license: 'Lizenz',
	tags: 'Tags',
	tagsHint: 'Mit Kommas trennen',
	fileName: 'Datei',
	metadataErrors: {
		tooLong: 'Eine der Angaben ist zu lang.',
		tagTooLong: 'Ein Tag darf höchstens 50 Zeichen haben.',
		invalidSource: 'Die Quelle muss eine Webadresse sein.'
	},
	filesMissing: (n: number) => (n === 1 ? 'Eine Datei fehlt' : `${n} Dateien fehlen`),
	filesDuplicated: (n: number) =>
		n === 1 ? 'Eine Datei ist mehrfach vorhanden' : `${n} Dateien sind mehrfach vorhanden`,
	missingFiles: 'Fehlende Dateien',
	missingHint:
		'Diese Dateien wurden beim letzten Einlesen nicht mehr gefunden. Tauchen sie wieder auf, auch an einem anderen Ort, sind ihre Angaben noch da. Entfernst du einen Eintrag, gehen Titel, Notizen und Tags verloren.',
	missingSince: (when: string) => `Verschwunden: ${when}`,
	nothingMissing: 'Es fehlen keine Dateien.',
	described: 'Mit eigenen Angaben',
	select: (name: string) => `${name} auswählen`,
	selectAll: 'Alle wählen',
	forget: 'Auswahl entfernen',
	duplicates: 'Mehrfach vorhanden',
	duplicatesHint: (size: string) =>
		`Diese Dateien haben genau den gleichen Inhalt. Die Kopien belegen zusammen ${size}. Die App löscht keine Dateien, das machst du selbst im Modellordner.`,
	noDuplicates: 'Keine Datei ist mehrfach vorhanden.',
	wrongAddress:
		'Die App ist für eine andere Adresse eingestellt. Anmelden und Speichern funktionieren so nicht.',
	openAt: 'Öffne sie unter:',
	orSetOrigin: 'Oder ändere diese Einstellung und erstelle den Container neu:',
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
	dimensions: 'Dimensions (W × D × H)',
	unknownYet: 'Not known yet',
	missingModel: (folder) => `This file is missing. It was last seen here: ${folder}`,
	viewerLabel: (name) => `3D view of ${name}. Arrow keys turn it, plus and minus zoom.`,
	viewerNeedsScript: 'The 3D view requires JavaScript.',
	open3d: 'Load 3D view',
	resetView: 'Reset view',
	loadingModel: 'Loading model …',
	convertingModel: 'Converting model …',
	largeFile: (size) => `This file is large (${size}). Loading it may take a while.`,
	viewerErrors: {
		damaged: 'This file cannot be displayed. You can still download it.',
		connection: 'The model could not be loaded.',
		signedOut: 'You are no longer signed in. Please reload the page.',
		stepUnsupported: 'This browser is too old to display STEP files.',
		noWebGl: 'This browser cannot display 3D graphics here.'
	},
	preview: 'Preview',
	previewsMissing: (n) =>
		n === 1 ? 'One model has no preview image yet.' : `${n} models have no preview image yet.`,
	previewsGenerate: 'Generate previews',
	previewsProgress: (done, total) => `Preview images: ${done} of ${total}`,
	previewsFailed: (n) =>
		n === 1 ? 'One file could not be displayed.' : `${n} files could not be displayed.`,
	previewsStopped: 'Generating was interrupted.',
	stop: 'Stop',
	licenses: 'Licenses',
	allModels: 'All models',
	mainMenu: 'Main menu',
	search: 'Search',
	searchTerm: 'Search term',
	searchIn: 'Search in',
	everywhere: 'Everywhere',
	withSubfolders: (folder) => `${folder} and its subfolders`,
	asGallery: 'As gallery with subfolders',
	allFormats: 'All formats',
	sortBy: 'Sort by',
	sorts: { relevance: 'Relevance', newest: 'Newest first', name: 'Name', size: 'Size' },
	apply: 'Apply',
	resetFilters: 'Reset filters',
	found: (n) => (n === 1 ? 'One model' : `${n} models`),
	nothingFound: 'No matching models.',
	pages: 'Pages',
	pageOf: (page, pages) => `Page ${page} of ${pages}`,
	previousPage: 'Previous',
	nextPage: 'Next',
	edit: 'Edit',
	save: 'Save',
	title: 'Title',
	notes: 'Notes',
	source: 'Source',
	sourceHint: 'Web address, for example from Printables or MakerWorld',
	license: 'License',
	tags: 'Tags',
	tagsHint: 'Separate with commas',
	fileName: 'File',
	metadataErrors: {
		tooLong: 'One of the entries is too long.',
		tagTooLong: 'A tag can have 50 characters at most.',
		invalidSource: 'The source must be a web address.'
	},
	filesMissing: (n) => (n === 1 ? 'One file is missing' : `${n} files are missing`),
	filesDuplicated: (n) => (n === 1 ? 'One file has copies' : `${n} files have copies`),
	missingFiles: 'Missing files',
	missingHint:
		'The last scan did not find these files any more. If they turn up again, even in another place, their details are still there. If you remove an entry, its title, notes and tags are lost.',
	missingSince: (when) => `Disappeared: ${when}`,
	nothingMissing: 'No files are missing.',
	described: 'With its own details',
	select: (name) => `Select ${name}`,
	selectAll: 'Select all',
	forget: 'Remove selected',
	duplicates: 'Duplicates',
	duplicatesHint: (size) =>
		`These files have exactly the same content. The copies take up ${size} in total. The app does not delete files, you do that yourself in the model folder.`,
	noDuplicates: 'There are no duplicates.',
	wrongAddress: 'The app is set up for another address. Signing in and saving do not work here.',
	openAt: 'Open it at:',
	orSetOrigin: 'Or change this setting and recreate the container:',
	notFound: 'This page does not exist.',
	somethingWrong: 'Something went wrong.',
	backToStart: 'Back to the start'
};

export type UploadErrorCode = keyof Messages['addErrors'];
/** Those the server reports, the others arise in the browser */
export type AddErrorCode = Exclude<UploadErrorCode, 'connection' | 'signedOut' | 'unexpected'>;

export type MetadataErrorCode = keyof Messages['metadataErrors'];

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
