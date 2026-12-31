# Plan: Benchytheca

Selbst gehostete Bibliothek für 3D-Druck-Modelle, für einen Nutzer. Die App liest
einen per Docker eingebundenen Ordner mit STL-, 3MF- und STEP-Dateien samt
Unterordnern ein, zeigt die Ordnerstruktur, macht alles durchsuchbar und bietet eine
3D-Ansicht im Browser. Neue Ordner und Modelle lassen sich auch in der App hinzufügen.

## Entscheidungen

- **Der Ordner ist maßgeblich.** Dateien können direkt dort oder über die App
  hinzukommen. Die App zeigt die Struktur so, wie sie auf der Platte liegt.
- **Jede Datei ist ein Modell** mit eigenem Titel, Notizen, Tags und Vorschaubild.
  Ordner sind reine Struktur.
- **Die App fügt nur hinzu.** Sie legt Ordner an und speichert hochgeladene Dateien,
  überschreibt, verschiebt und löscht im Modellordner aber nichts.
- **Metadaten bleiben getrennt.** Titel, Notizen, Tags und Vorschaubilder liegen im
  Datenordner der App.
- **Technik:** TypeScript mit SvelteKit, SQLite über Drizzle, Volltextsuche mit
  FTS5, three.js für 3D, `occt-wasm` für STEP, Tests mit Vitest und
  Playwright.
- **Webstandards statt Chrome:** Die App funktioniert gleichwertig in allen modernen
  Browsern, siehe unten.
- **Sprachen:** Deutsch und Englisch, automatisch nach der Browsersprache oder in der
  App ausgewählt. Bei allen anderen Browsersprachen erscheint Englisch.
- **README, Beispiele und Startmeldungen** sind auf Englisch.
- **Automatischer Dark Mode:** Die App folgt der hellen oder dunklen Einstellung des
  Systems.
- **Betrieb:** Docker ist der vorgesehene Weg, siehe unten.
- **Login:** ein Passwort per Umgebungsvariable.
- **Reverse Proxy und HTTPS gehören nicht zur App.** Das entscheidet jeder, der sie
  betreibt, selbst.

## Funktionen der ersten Version

- Ordner einlesen: beim Start, in festem Abstand und per Knopf
- Ordneransicht: Baum, Pfadleiste und Inhalt des gewählten Ordners, auch leere
  Ordner
- Suche überall oder nur im gewählten Ordner samt Unterordnern, auch nach
  Ordnernamen
- Neue Ordner anlegen
- Upload in den gewählten Ordner per Drag-and-drop, auch mehrere Dateien
- Galerie mit Vorschaubildern, Volltextsuche, Tag-Filter und Sortierung
- Modellseite mit Titel, Notizen, Quell-Link, Lizenz und Tags
- 3D-Ansicht mit Abmessungen in mm
- Download einzelner Dateien oder eines ganzen Ordners als ZIP
- Anzeige von Duplikaten und fehlenden Dateien

**Später:** Umbenennen, Verschieben und Löschen in der App, mehrere Dateien zu einem
Objekt zusammenfassen, Druckhistorie, Sammlungen, „Im Slicer öffnen“,
Compose-Beispiel mit Caddy oder nginx, fertiges Image zum Herunterladen.

**Nicht geplant:** mehrere Nutzer, Teilen, eigenes Slicing.

## Browser

- Unterstützt werden Firefox, Safari, Chrome und Edge, auf Desktop und Handy.
- Maßstab ist „Baseline Widely available“: Webfunktionen, die seit mindestens 30
  Monaten in allen diesen Browsern vorhanden sind.
- Schnittstellen, die es nur in einzelnen Browsern gibt, sind höchstens eine
  Ergänzung. Jede Funktion muss auch ohne sie nutzbar sein.
- Funktionen werden zur Laufzeit geprüft, nicht über den Browsernamen.
- Die Playwright-Tests laufen in der CI mit Chromium, Firefox und WebKit. Ein Fehler in
  einem davon zählt wie ein Fehler in allen.
- WebKit in Playwright ist nicht ganz Safari. Vor einer Veröffentlichung wird die
  3D-Ansicht zusätzlich in echtem Safari geprüft, auch auf dem iPhone.

## Sprachen und Dark Mode

- Alle Texte der Oberfläche liegen in `src/lib/i18n.ts`. Fehlt eine Übersetzung,
  schlägt die Typprüfung fehl.
- Der Server wählt die Sprache über `Accept-Language`. Eine Auswahl in der App hat
  Vorrang und liegt in einem Cookie, gilt also je Browser. Beides funktioniert auch ohne
  JavaScript. Titel, Notizen und Tags werden nicht übersetzt.
- Hell und Dunkel werden über `prefers-color-scheme` gesteuert. Wechselt das System,
  wechselt die App ohne Neuladen.
- Text erreicht in beiden Modi den Kontrast nach WCAG AA.
- Die 3D-Ansicht folgt dem Modus ebenfalls. Selbst erzeugte Vorschaubilder haben einen
  durchsichtigen Hintergrund und passen so zu beiden.

## Betrieb mit Docker

- Ein Container, ein HTTP-Port, keine weiteren Dienste
- Zwei Einbindungen, jeweils Docker-Volume oder fester Ordner: `/models` (Modelle,
  lesen und schreiben) und `/data` (Datenbank und Vorschaubilder)
- Ist `/models` nur lesend eingebunden, läuft die App trotzdem und blendet Upload und
  „Neuer Ordner“ aus
- Konfiguration nur über Umgebungsvariablen: Passwort, öffentliche Adresse,
  Abstand der Läufe, maximale Uploadgröße
- Läuft ohne root, mit einstellbarer Benutzer- und Gruppen-ID für die Volumes
- Datenbank-Migrationen laufen beim Start automatisch
- Healthcheck und Logs auf stdout
- Eine einfache `compose.yaml` ohne Proxy liegt im Repo
- Funktioniert direkt über HTTP im Heimnetz und hinter einem beliebigen Reverse
  Proxy. Cookies und Formularschutz richten sich nach der öffentlichen Adresse.

## Einlesen des Ordners

### Dateien und Ordner

- Jede STL-, 3MF- oder STEP-Datei (`.step`, `.stp`) wird ein Modell, egal wie tief sie
  liegt. Groß- und Kleinschreibung der Endung ist egal.
- Der Titel kommt zunächst vom Dateinamen und ist in der App änderbar. Die Datei
  selbst wird dabei nicht umbenannt.
- Andere Dateitypen werden ignoriert.

### Erkennung von Änderungen

Die Prüfsumme wird nur neu berechnet, wenn Größe oder Änderungszeit abweichen.

| Befund | Reaktion |
|---|---|
| Neuer Pfad, unbekannte Prüfsumme | Datei neu aufnehmen |
| Neuer Pfad, gleiche Prüfsumme, alter Pfad fehlt | als verschoben behandeln, Metadaten behalten |
| Neuer Pfad, gleiche Prüfsumme, alter Pfad existiert | als Duplikat anzeigen |
| Gleicher Pfad, andere Prüfsumme | Inhalt geändert: Abmessungen und Vorschaubild erneuern |
| Pfad fehlt | als fehlend markieren, Metadaten nicht löschen |

- Wird ein Ordner umbenannt, gelten seine Dateien als verschoben und behalten ihre
  Metadaten.
- Ist der Wurzelordner nicht erreichbar, oder leer, obwohl schon Dateien bekannt sind,
  bricht der Lauf ab. Ein nicht eingebundenes Laufwerk darf nicht alle Modelle als
  fehlend markieren.
- Dateien, deren Größe sich noch ändert, werden erst beim nächsten Lauf gelesen.
- Regelmäßige Läufe statt reiner Dateiüberwachung, weil Netzlaufwerke Änderungen
  oft nicht zuverlässig melden.

### Vorschaubilder

1. Eingebettetes Vorschaubild aus der 3MF-Datei, falls vorhanden
2. Sonst erzeugt der Browser das Bild beim ersten Öffnen und speichert es auf dem
   Server
3. Ein Knopf „Fehlende Vorschaubilder erzeugen“ arbeitet den Rest im geöffneten
   Browser ab

### STEP-Dateien

- STEP beschreibt exakte Flächen statt Dreiecke. Für die Anzeige rechnet der Browser
  die Datei mit `occt-wasm` (OpenCascade 8 als WebAssembly) in ein Dreiecksnetz um.
  Die Originaldatei bleibt unverändert.
- Die Umrechnung läuft in einem Web Worker, damit die Oberfläche bedienbar bleibt.
- Die Bibliothek (rund 7 MB mit gzip, laut Projekt 4,5 MB mit Brotli) wird erst geladen, wenn eine STEP-Datei
  geöffnet wird, und von der App selbst ausgeliefert.
- Abmessungen und Vorschaubild entstehen nach der Umrechnung im Browser.
- Nötig sind Chrome oder Edge ab 114, Firefox ab 121 oder Safari ab 17.2. In älteren
  Browsern fehlt nur die STEP-Ansicht.
- Lässt sich eine Datei nicht umrechnen, bleibt sie auffindbar und herunterladbar.

## Ordner anlegen und hochladen

- Erlaubt sind STL, 3MF und STEP bis zur eingestellten Größe.
- Existiert der Name schon, wird nichts überschrieben. Die App schlägt einen freien
  Namen vor.
- Ist derselbe Inhalt schon vorhanden, weist die App auf den Fundort hin.
- Uploads werden gestreamt, zuerst unter einem temporären Namen gespeichert und erst
  am Ende umbenannt. Das Einlesen ignoriert temporäre Dateien.
- Namen und Pfade werden geprüft. Kein Zugriff führt aus `/models` hinaus, auch nicht
  über symbolische Links.
- Neue Dateien erscheinen sofort, ohne auf den nächsten Lauf zu warten.

## Datenmodell

- `folders`: relativer Pfad, übergeordneter Ordner
- `models`: Ordner, relativer Pfad, Format, Größe, Änderungszeit, Prüfsumme,
  Abmessungen, Vorschaubild, Titel, Notizen, Quelle, Lizenz, fehlend seit, Zeitstempel
- `tags`, `model_tags`
- `scans`: Beginn, Ende, Ergebnis, Fehler

## Schritte

1. **Grundgerüst:** SvelteKit, Datenbank, Login, Dockerfile, `compose.yaml`, CI.
   Fertig, wenn `docker compose up` die App startet, der Login funktioniert und die
   CI das Image baut, startet und in Chromium, Firefox und WebKit testet.
2. **Einlesen und Ordneransicht:** Änderungserkennung, Ordnerbaum, Download.
   Fertig, wenn jede Zeile der Tabelle oben durch einen Test abgedeckt ist.
3. **Hinzufügen:** Ordner anlegen, Upload.
   Fertig, wenn Tests Namenskonflikte, abgebrochene Uploads und Pfade außerhalb von
   `/models` abdecken.
4. **3D-Ansicht:** Viewer für STL und 3MF, danach STEP, Abmessungen, Vorschaubilder.
   Fertig, wenn alle drei Formate in allen drei Test-Browsern mit richtigen Abmessungen erscheinen und auch sehr
   große echte Dateien benutzbar sind.
5. **Finden:** Galerie, Tags, Suche, Filter, Metadaten bearbeiten.
6. **Feinschliff:** Handy-Ansicht, Ansicht für fehlende Dateien und Duplikate,
   Backup-Anleitung.

## Risiken

- **Große Dateien im Browser:** in Schritt 4 mit echten Dateien testen, notfalls
  erst auf Klick laden.
- **Komplexe STEP-Dateien:** Die Umrechnung kann lange dauern und viel Speicher
  brauchen. Mit echten Dateien testen; notfalls das Ergebnis in `/data` ablegen.
- **`occt-wasm` hängt an einer Person** und bringt häufig neue Hauptversionen. Version
  festschreiben und hinter einer eigenen Schnittstelle kapseln, damit ein Wechsel
  möglich bleibt.
- **Lizenz:** Der OpenCascade-Teil steht unter LGPL-2.1 mit Ausnahme. Lizenztexte und
  Quellenhinweis mitliefern.
- **Schreibrechte im eingebundenen Ordner:** beim Start prüfen und verständlich melden.
- **Erster Lauf bei großen Sammlungen:** im Hintergrund mit Fortschrittsanzeige.
