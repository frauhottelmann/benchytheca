const de = {
	signIn: 'Anmelden',
	signOut: 'Abmelden',
	password: 'Passwort',
	firstUser: 'Der erste Benutzer heißt „admin“.',
	signInErrors: {
		wrongPassword: 'Name oder Passwort stimmt nicht.',
		wrongCode: 'Der Code stimmt nicht oder wurde schon benutzt.',
		expired: 'Das hat zu lange gedauert. Bitte melde dich noch einmal an.',
		tooManyAttempts: 'Zu viele Fehlversuche. Bitte warte eine Viertelstunde.'
	},
	code: 'Code',
	codeHint: 'Sechs Ziffern aus deiner Authenticator-App oder ein Wiederherstellungscode',
	backToSignIn: 'Zurück zur Anmeldung',
	account: 'Konto',
	role: 'Rolle',
	roles: { viewer: 'Betrachter', editor: 'Bearbeiter', admin: 'Admin' },
	roleHints: {
		viewer: 'Ansehen und herunterladen',
		editor: 'Dazu hochladen und ändern',
		admin: 'Dazu Benutzer verwalten'
	},
	changePassword: 'Passwort ändern',
	passwordChanged: 'Das Passwort ist geändert. Andere Browser wurden abgemeldet.',
	mustChangePassword:
		'Dein Passwort hat jemand anderes vergeben. Bitte wähle jetzt ein eigenes, das nur du kennst.',
	currentPassword: 'Jetziges Passwort',
	newPassword: 'Neues Passwort',
	newPasswordHint: 'Mindestens 8 Zeichen. Länger ist besser.',
	repeatPassword: 'Neues Passwort wiederholen',
	accountErrors: {
		wrongPassword: 'Das jetzige Passwort stimmt nicht.',
		wrongCode: 'Der Code stimmt nicht. Geht die Uhr auf diesem Gerät und auf dem Server richtig?',
		tooManyAttempts: 'Zu viele Fehlversuche. Bitte warte eine Viertelstunde.',
		repeatedWrong: 'Die beiden neuen Passwörter sind verschieden.'
	},
	twoFactor: 'Zweiter Faktor',
	twoFactorOn: 'Eingeschaltet',
	twoFactorOff: 'Ausgeschaltet',
	twoFactorIntro:
		'Beim Anmelden wird dann zusätzlich ein Code aus einer Authenticator-App abgefragt, zum Beispiel aus Aegis, 2FAS oder deinem Passwortmanager.',
	twoFactorSetUp: 'Einrichten',
	twoFactorScan: 'Lies diesen QR-Code mit deiner Authenticator-App ein.',
	twoFactorQrLabel: 'QR-Code für die Authenticator-App',
	twoFactorOpenApp: 'In der App auf diesem Gerät öffnen',
	twoFactorManual: 'Oder gib diesen Schlüssel von Hand ein:',
	twoFactorConfirm: 'Gib zum Abschluss den Code ein, den die App jetzt anzeigt.',
	twoFactorEnable: 'Einschalten',
	twoFactorDisable: 'Ausschalten',
	recoveryCodes: 'Wiederherstellungscodes',
	recoveryCodesHint:
		'Damit kommst du hinein, wenn du die Authenticator-App verlierst. Jeder Code gilt einmal. Bewahre sie sicher auf, sie werden nur jetzt angezeigt.',
	recoveryCodesLeft: (n: number) =>
		n === 1 ? 'Ein Wiederherstellungscode ist übrig.' : `${n} Wiederherstellungscodes sind übrig.`,
	recoveryCodesRenew: 'Neue Codes erzeugen',
	recoveryCodesRenewHint: 'Die alten gelten dann nicht mehr.',
	users: 'Benutzer',
	manageUsers: 'Benutzer verwalten',
	newUser: 'Neuer Benutzer',
	you: 'Du',
	passwordPending: 'Noch kein eigenes Passwort',
	firstPassword: (name: string) => `Erstes Passwort für ${name}:`,
	firstPasswordHint:
		'Es wird nur jetzt angezeigt. Bei der ersten Anmeldung muss es durch ein eigenes ersetzt werden.',
	manage: (name: string) => `${name} verwalten`,
	resetPassword: 'Passwort zurücksetzen',
	resetPasswordHint: 'Erzeugt ein neues erstes Passwort und meldet den Benutzer überall ab.',
	resetTwoFactor: 'Zweiten Faktor ausschalten',
	removeUser: 'Benutzer entfernen',
	removeUserConfirm: (name: string) =>
		`${name} und alle persönlichen Notizen, Sammlungen und Gedruckt-Häkchen endgültig löschen. Die Modelle bleiben.`,
	userErrors: {
		invalidName: 'Dieser Name ist nicht möglich. Er darf höchstens 50 Zeichen haben.',
		nameTaken: 'Diesen Namen gibt es schon.',
		lastAdmin: 'Es muss mindestens einen Admin geben.',
		passwordTooShort: 'Das neue Passwort muss mindestens 8 Zeichen haben.',
		passwordTooLong: 'Das neue Passwort ist zu lang.'
	},
	notAllowed: 'Dafür reicht deine Rolle nicht aus.',
	language: 'Sprache',
	automatic: 'Automatisch',
	models: 'Modelle',
	folders: 'Ordner',
	emptyFolder: 'In diesem Ordner sind keine Modelle.',
	name: 'Name',
	format: 'Format',
	size: 'Größe',
	download: 'Herunterladen',
	openInSlicer: 'In OrcaSlicer öffnen',
	slicerOpens:
		'OrcaSlicer sollte sich jetzt öffnen und die Datei laden. Falls nicht, ist es vielleicht nicht installiert. Lade die Datei dann herunter oder versuche es noch einmal:',
	slicerOpen: 'OrcaSlicer öffnen',
	slicerLinkInvalid:
		'Dieser Link ist abgelaufen. Öffne das Modell noch einmal aus Benchytheca heraus.',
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
		gone: 'Das ist nicht mehr da. Lies den Ordner neu ein.',
		intoItself: 'Ein Ordner kann nicht in sich selbst verschoben werden.',
		otherDrive:
			'Das liegt auf einem anderen Laufwerk als das Ziel oder der Papierkorb. Die App kann es dorthin nicht verschieben.',
		lastCopy: 'Das ist die letzte Kopie. Sie bleibt erhalten.',
		notInTrash: 'Das liegt nicht mehr im Papierkorb.',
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
	found: (n: number) => (n === 1 ? 'Ein Treffer' : `${n} Treffer`),
	nothingFound: 'Nichts Passendes gefunden.',
	pages: 'Seiten',
	pageOf: (page: number, pages: number) => `Seite ${page} von ${pages}`,
	previousPage: 'Zurück',
	nextPage: 'Weiter',
	edit: 'Bearbeiten',
	save: 'Speichern',
	title: 'Titel',
	notes: 'Notizen',
	editNotes: 'Eigene Notizen ändern',
	addNotes: 'Notizen hinzufügen',
	notesHint: 'Nur du siehst deine Notizen.',
	source: 'Quelle',
	sourceHint: 'Webadresse, zum Beispiel von Printables oder MakerWorld',
	license: 'Lizenz',
	tags: 'Tags',
	tagsHint: 'Mit Kommas trennen',
	fileName: 'Datei',
	metadataErrors: {
		tooLong: 'Eine der Angaben ist zu lang.',
		tagTooLong: 'Ein Tag darf höchstens 50 Zeichen haben.',
		invalidSource: 'Die Quelle muss eine Webadresse sein.',
		titleMissing: 'Der Titel fehlt.'
	},
	printed: 'Gedruckt',
	notPrinted: 'Noch nicht gedruckt',
	allPrinted: 'Alle',
	printedOf: (n: number, total: number) => `${n} von ${total} gedruckt`,
	printDate: 'Datum',
	setDate: 'Datum übernehmen',
	printHint: 'Das Datum kann leer bleiben. Nur du siehst das Häkchen.',
	collection: 'Sammlung',
	collections: 'Sammlungen',
	allCollections: 'Alle',
	collectionsHint: 'Nur du siehst deine Sammlungen.',
	noCollections: 'Du hast noch keine Sammlungen.',
	newCollection: 'Neue Sammlung',
	description: 'Beschreibung',
	entries: (n: number) => (n === 1 ? 'Ein Eintrag' : `${n} Einträge`),
	entriesGone: (n: number) =>
		n === 1
			? 'Ein weiterer Eintrag fehlt oder liegt im Papierkorb.'
			: `${n} weitere Einträge fehlen oder liegen im Papierkorb.`,
	emptyCollection:
		'Diese Sammlung ist noch leer. Füge Modelle auf ihrer Seite oder im Ordner hinzu.',
	chooseCollections: 'Sammlungen auswählen',
	collectSelected: 'Auswahl sammeln',
	addToCollection: 'Zu einer Sammlung hinzufügen',
	collectHint: (n: number) =>
		n === 1 ? 'Ein Modell ist ausgewählt.' : `${n} Modelle sind ausgewählt.`,
	add: 'Hinzufügen',
	createAndAdd: 'Anlegen und hinzufügen',
	searchCollection: 'In dieser Sammlung suchen',
	removeEntries: 'Einträge herausnehmen',
	removeFromCollection: 'Auswahl aus der Sammlung nehmen',
	deleteCollection: 'Sammlung löschen',
	deleteCollectionConfirm:
		'Die Sammlung endgültig löschen. Die Modelle und Objekte bleiben erhalten.',
	collectionErrors: {
		nameMissing: 'Der Name fehlt.',
		nameTaken: 'Du hast schon eine Sammlung mit diesem Namen.',
		tooLong: 'Der Text ist zu lang.'
	},
	object: 'Objekt',
	partOf: 'Gehört zu:',
	files: (n: number) => (n === 1 ? 'Eine Datei' : `${n} Dateien`),
	filesOfObject: 'Dateien',
	group: 'Zu einem Objekt zusammenfassen',
	groupHint: (n: number) =>
		n === 1
			? 'Ein Modell ist ausgewählt. Die Galerie zeigt ein Objekt nur einmal statt jede Datei einzeln. Die Dateien bleiben, wo sie sind.'
			: `${n} Modelle sind ausgewählt. Die Galerie zeigt ein Objekt nur einmal statt jede Datei einzeln. Die Dateien bleiben, wo sie sind.`,
	groupedAlready: (titles: string) =>
		`Ein Modell kann nur zu einem Objekt gehören. Hier wird es herausgenommen: ${titles}`,
	newObject: 'Titel des neuen Objekts',
	createObject: 'Objekt anlegen',
	existingObject: 'Vorhandenes Objekt',
	addToObject: 'Zu diesem Objekt hinzufügen',
	downloadObject: 'Als ZIP herunterladen',
	objectFilesGone: (n: number) =>
		n === 1
			? 'Eine weitere Datei fehlt oder liegt im Papierkorb.'
			: `${n} weitere Dateien fehlen oder liegen im Papierkorb.`,
	manageFiles: 'Dateien und Titelbild',
	cover: 'Titelbild',
	coverAutomatic: 'Automatisch',
	setCover: 'Titelbild festlegen',
	removeFromObject: 'Auswahl aus dem Objekt nehmen',
	dissolve: 'Objekt auflösen',
	dissolveConfirm:
		'Titel, Tags und die Notizen aller Benutzer zu diesem Objekt entfernen. In Sammlungen treten seine Dateien an seine Stelle. Die Dateien und ihre eigenen Angaben bleiben erhalten.',
	organize: 'Verwalten',
	organizeSelected: 'Auswahl verwalten',
	selection: 'Auswahl',
	nothingSelected: 'Es ist nichts ausgewählt.',
	rename: 'Umbenennen',
	renameFileHint: 'Das ändert den Namen der Datei. Der Titel bleibt, wie er ist.',
	move: 'Verschieben',
	targetFolder: 'Zielordner',
	moveToFreeName: 'Unter freiem Namen verschieben',
	delete: 'Löschen',
	deleteHint: (days: number) =>
		`Gelöschtes kommt in den Papierkorb und lässt sich dort ${days} Tage lang wiederherstellen.`,
	deleteOthers: (n: number) =>
		n === 1
			? 'Darin ist auch eine Datei, die die App nicht anzeigt. Sie wird mit gelöscht.'
			: `Darin sind auch ${n} Dateien, die die App nicht anzeigt. Sie werden mit gelöscht.`,
	toTrash: 'In den Papierkorb',
	notChanged: 'Das hat nicht geklappt:',
	trash: 'Papierkorb',
	trashCount: (n: number) => (n === 1 ? 'Papierkorb: ein Eintrag' : `Papierkorb: ${n} Einträge`),
	trashEmpty: 'Der Papierkorb ist leer.',
	trashHint: (days: number) =>
		`Was länger als ${days} Tage hier liegt, löscht die App beim nächsten Einlesen endgültig.`,
	trashedBy: (when: string, who: string | null) =>
		who ? `Gelöscht ${when} von ${who}` : `Gelöscht ${when}`,
	trashedModel: 'Diese Datei liegt im Papierkorb.',
	folderWith: (n: number) => (n === 1 ? 'Ordner mit einem Modell' : `Ordner mit ${n} Modellen`),
	restore: 'Wiederherstellen',
	restoreToFreeName: 'Unter freiem Namen wiederherstellen',
	purge: 'Endgültig löschen',
	purgeConfirm:
		'Die Auswahl endgültig löschen, mit Titeln, Tags und den Notizen aller Benutzer. Das lässt sich nicht rückgängig machen.',
	selectCopies: 'Alle bis auf die jeweils erste wählen',
	filesMissing: (n: number) => (n === 1 ? 'Eine Datei fehlt' : `${n} Dateien fehlen`),
	filesDuplicated: (n: number) =>
		n === 1 ? 'Eine Datei ist mehrfach vorhanden' : `${n} Dateien sind mehrfach vorhanden`,
	missingFiles: 'Fehlende Dateien',
	missingHint:
		'Diese Dateien wurden beim letzten Einlesen nicht mehr gefunden. Tauchen sie wieder auf, auch an einem anderen Ort, sind ihre Angaben noch da. Entfernst du einen Eintrag, gehen Titel, Tags und die Notizen aller Benutzer verloren.',
	missingSince: (when: string) => `Verschwunden: ${when}`,
	nothingMissing: 'Es fehlen keine Dateien.',
	described: 'Mit eigenen Angaben',
	select: (name: string) => `${name} auswählen`,
	selectAll: 'Alle wählen',
	forget: 'Auswahl entfernen',
	duplicates: 'Mehrfach vorhanden',
	duplicatesHint: (size: string) =>
		`Diese Dateien haben genau den gleichen Inhalt. Die Kopien belegen zusammen ${size}. Gelöschte Kopien kommen in den Papierkorb, die letzte bleibt immer erhalten.`,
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
	firstUser: 'The first user is called “admin”.',
	signInErrors: {
		wrongPassword: 'The name or password is incorrect.',
		wrongCode: 'The code is incorrect or has been used already.',
		expired: 'That took too long. Please sign in again.',
		tooManyAttempts: 'Too many failed attempts. Please wait 15 minutes.'
	},
	code: 'Code',
	codeHint: 'Six digits from your authenticator app, or a recovery code',
	backToSignIn: 'Back to sign-in',
	account: 'Account',
	role: 'Role',
	roles: { viewer: 'Viewer', editor: 'Editor', admin: 'Admin' },
	roleHints: {
		viewer: 'View and download',
		editor: 'Also upload and edit',
		admin: 'Also manage users'
	},
	changePassword: 'Change password',
	passwordChanged: 'The password has been changed. Other browsers were signed out.',
	mustChangePassword:
		'Your password was given out by someone else. Please choose one now that only you know.',
	currentPassword: 'Current password',
	newPassword: 'New password',
	newPasswordHint: 'At least 8 characters. Longer is better.',
	repeatPassword: 'Repeat new password',
	accountErrors: {
		wrongPassword: 'The current password is incorrect.',
		wrongCode: 'The code is incorrect. Are the clocks of this device and of the server right?',
		tooManyAttempts: 'Too many failed attempts. Please wait 15 minutes.',
		repeatedWrong: 'The two new passwords are different.'
	},
	twoFactor: 'Second factor',
	twoFactorOn: 'Turned on',
	twoFactorOff: 'Turned off',
	twoFactorIntro:
		'Signing in then also asks for a code from an authenticator app, for example Aegis, 2FAS or your password manager.',
	twoFactorSetUp: 'Set up',
	twoFactorScan: 'Scan this QR code with your authenticator app.',
	twoFactorQrLabel: 'QR code for the authenticator app',
	twoFactorOpenApp: 'Open in the app on this device',
	twoFactorManual: 'Or enter this key by hand:',
	twoFactorConfirm: 'To finish, enter the code that the app shows now.',
	twoFactorEnable: 'Turn on',
	twoFactorDisable: 'Turn off',
	recoveryCodes: 'Recovery codes',
	recoveryCodesHint:
		'They let you in if you lose the authenticator app. Each code works once. Keep them in a safe place, they are only shown now.',
	recoveryCodesLeft: (n) =>
		n === 1 ? 'One recovery code is left.' : `${n} recovery codes are left.`,
	recoveryCodesRenew: 'Create new codes',
	recoveryCodesRenewHint: 'The old ones then no longer work.',
	users: 'Users',
	manageUsers: 'Manage users',
	newUser: 'New user',
	you: 'You',
	passwordPending: 'No password of their own yet',
	firstPassword: (name) => `First password for ${name}:`,
	firstPasswordHint:
		'It is only shown now. It has to be replaced when signing in for the first time.',
	manage: (name) => `Manage ${name}`,
	resetPassword: 'Reset password',
	resetPasswordHint: 'Creates a new first password and signs the user out everywhere.',
	resetTwoFactor: 'Turn off second factor',
	removeUser: 'Remove user',
	removeUserConfirm: (name) =>
		`Delete ${name} and all their personal notes, collections and printed marks for good. The models stay.`,
	userErrors: {
		invalidName: 'This name is not possible. It can have 50 characters at most.',
		nameTaken: 'This name is already taken.',
		lastAdmin: 'There must be at least one admin.',
		passwordTooShort: 'The new password must have at least 8 characters.',
		passwordTooLong: 'The new password is too long.'
	},
	notAllowed: 'Your role does not allow this.',
	language: 'Language',
	automatic: 'Automatic',
	models: 'Models',
	folders: 'Folders',
	emptyFolder: 'There are no models in this folder.',
	name: 'Name',
	format: 'Format',
	size: 'Size',
	download: 'Download',
	openInSlicer: 'Open in OrcaSlicer',
	slicerOpens:
		'OrcaSlicer should now open and load the file. If it does not, it may not be installed. Download the file instead, or try again:',
	slicerOpen: 'Open OrcaSlicer',
	slicerLinkInvalid: 'This link has expired. Open the model from Benchytheca again.',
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
		gone: 'This is no longer there. Scan the folder again.',
		intoItself: 'A folder cannot be moved into itself.',
		otherDrive:
			'This is on another drive than its destination or the trash. The app cannot move it there.',
		lastCopy: 'This is the last copy. It is kept.',
		notInTrash: 'This is no longer in the trash.',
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
	found: (n) => (n === 1 ? 'One result' : `${n} results`),
	nothingFound: 'Nothing matches.',
	pages: 'Pages',
	pageOf: (page, pages) => `Page ${page} of ${pages}`,
	previousPage: 'Previous',
	nextPage: 'Next',
	edit: 'Edit',
	save: 'Save',
	title: 'Title',
	notes: 'Notes',
	editNotes: 'Change my notes',
	addNotes: 'Add notes',
	notesHint: 'Only you can see your notes.',
	source: 'Source',
	sourceHint: 'Web address, for example from Printables or MakerWorld',
	license: 'License',
	tags: 'Tags',
	tagsHint: 'Separate with commas',
	fileName: 'File',
	metadataErrors: {
		tooLong: 'One of the entries is too long.',
		tagTooLong: 'A tag can have 50 characters at most.',
		invalidSource: 'The source must be a web address.',
		titleMissing: 'The title is missing.'
	},
	printed: 'Printed',
	notPrinted: 'Not printed yet',
	allPrinted: 'All',
	printedOf: (n, total) => `${n} of ${total} printed`,
	printDate: 'Date',
	setDate: 'Set date',
	printHint: 'The date can be left empty. Only you can see this mark.',
	collection: 'Collection',
	collections: 'Collections',
	allCollections: 'All',
	collectionsHint: 'Only you can see your collections.',
	noCollections: 'You have no collections yet.',
	newCollection: 'New collection',
	description: 'Description',
	entries: (n) => (n === 1 ? 'One entry' : `${n} entries`),
	entriesGone: (n) =>
		n === 1
			? 'One more entry is missing or in the trash.'
			: `${n} more entries are missing or in the trash.`,
	emptyCollection: 'This collection is still empty. Add models on their page or in their folder.',
	chooseCollections: 'Choose collections',
	collectSelected: 'Collect selected',
	addToCollection: 'Add to a collection',
	collectHint: (n) => (n === 1 ? 'One model is selected.' : `${n} models are selected.`),
	add: 'Add',
	createAndAdd: 'Create and add',
	searchCollection: 'Search in this collection',
	removeEntries: 'Take out entries',
	removeFromCollection: 'Take selected out of the collection',
	deleteCollection: 'Delete collection',
	deleteCollectionConfirm: 'Delete the collection for good. The models and objects are kept.',
	collectionErrors: {
		nameMissing: 'The name is missing.',
		nameTaken: 'You already have a collection with this name.',
		tooLong: 'The text is too long.'
	},
	object: 'Object',
	partOf: 'Part of:',
	files: (n) => (n === 1 ? 'One file' : `${n} files`),
	filesOfObject: 'Files',
	group: 'Group into an object',
	groupHint: (n) =>
		n === 1
			? 'One model is selected. The gallery shows an object once instead of each of its files. The files stay where they are.'
			: `${n} models are selected. The gallery shows an object once instead of each of its files. The files stay where they are.`,
	groupedAlready: (titles) =>
		`A model can only belong to one object. It is taken out of: ${titles}`,
	newObject: 'Title of the new object',
	createObject: 'Create object',
	existingObject: 'Existing object',
	addToObject: 'Add to this object',
	downloadObject: 'Download as ZIP',
	objectFilesGone: (n) =>
		n === 1
			? 'One more file is missing or in the trash.'
			: `${n} more files are missing or in the trash.`,
	manageFiles: 'Files and cover image',
	cover: 'Cover image',
	coverAutomatic: 'Automatic',
	setCover: 'Set cover image',
	removeFromObject: 'Take selected out of the object',
	dissolve: 'Dissolve object',
	dissolveConfirm:
		'Remove the title, tags and the notes of all users on this object. In collections, its files take its place. The files and their own details are kept.',
	organize: 'Manage',
	organizeSelected: 'Manage selected',
	selection: 'Selection',
	nothingSelected: 'Nothing is selected.',
	rename: 'Rename',
	renameFileHint: 'This changes the name of the file. The title stays as it is.',
	move: 'Move',
	targetFolder: 'Destination folder',
	moveToFreeName: 'Move under a free name',
	delete: 'Delete',
	deleteHint: (days) => `Deleted items go to the trash and can be restored for ${days} days.`,
	deleteOthers: (n) =>
		n === 1
			? 'This includes one file that the app does not show. It is deleted as well.'
			: `This includes ${n} files that the app does not show. They are deleted as well.`,
	toTrash: 'Move to trash',
	notChanged: 'This did not work:',
	trash: 'Trash',
	trashCount: (n) => (n === 1 ? 'Trash: one item' : `Trash: ${n} items`),
	trashEmpty: 'The trash is empty.',
	trashHint: (days) =>
		`What has been here for more than ${days} days is deleted for good by the next scan.`,
	trashedBy: (when, who) => (who ? `Deleted ${when} by ${who}` : `Deleted ${when}`),
	trashedModel: 'This file is in the trash.',
	folderWith: (n) => (n === 1 ? 'Folder with one model' : `Folder with ${n} models`),
	restore: 'Restore',
	restoreToFreeName: 'Restore under a free name',
	purge: 'Delete for good',
	purgeConfirm:
		'Delete the selection for good, with titles, tags and the notes of all users. This cannot be undone.',
	selectCopies: 'Select all but the first of each',
	filesMissing: (n) => (n === 1 ? 'One file is missing' : `${n} files are missing`),
	filesDuplicated: (n) => (n === 1 ? 'One file has copies' : `${n} files have copies`),
	missingFiles: 'Missing files',
	missingHint:
		'The last scan did not find these files any more. If they turn up again, even in another place, their details are still there. If you remove an entry, its title, its tags and the notes of all users are lost.',
	missingSince: (when) => `Disappeared: ${when}`,
	nothingMissing: 'No files are missing.',
	described: 'With its own details',
	select: (name) => `Select ${name}`,
	selectAll: 'Select all',
	forget: 'Remove selected',
	duplicates: 'Duplicates',
	duplicatesHint: (size) =>
		`These files have exactly the same content. The copies take up ${size} in total. Deleted copies go to the trash, and the last one is always kept.`,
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

export type UserErrorCode = keyof Messages['userErrors'];

export type CollectionErrorCode = keyof Messages['collectionErrors'];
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
