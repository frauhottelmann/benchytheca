# Plan: Benchytheca

Selbst gehostete Bibliothek für 3D-Druck-Modelle, für einen Nutzer. Die App liest
einen per Docker eingebundenen Ordner mit STL- und 3MF-Dateien samt Unterordnern
ein, zeigt die Ordnerstruktur, macht alles durchsuchbar und bietet eine 3D-Ansicht im
Browser. Neue Ordner und Modelle lassen sich auch in der App hinzufügen.

## Entscheidungen

- **Der Ordner ist maßgeblich.** Dateien können direkt dort oder über die App
  hinzukommen. Die App zeigt die Struktur so, wie sie auf der Platte liegt.
- **Die App fügt nur hinzu.** Sie legt Ordner an und speichert hochgeladene Dateien,
  überschreibt, verschiebt und löscht im Modellordner aber nichts.
- **Metadaten bleiben getrennt.** Titel, Notizen, Tags und Vorschaubilder liegen im
  Datenordner der App.
- **Technik:** TypeScript mit SvelteKit, SQLite über Drizzle, Volltextsuche mit
  FTS5, three.js für 3D, Tests mit Vitest und Playwright.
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
- Download einzelner Dateien oder des ganzen Modells als ZIP
- Anzeige von Duplikaten und fehlenden Dateien

**Später:** Umbenennen, Verschieben und Löschen in der App, Modelle manuell
zusammenfassen, Druckhistorie,
Sammlungen, „Im Slicer öffnen“, STEP-Dateien, Compose-Beispiel mit Caddy oder
nginx, fertiges Image zum Herunterladen.

**Nicht geplant:** mehrere Nutzer, Teilen, eigenes Slicing.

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

### Zuordnung von Dateien zu Modellen

- Jeder Ordner, der direkt STL- oder 3MF-Dateien enthält, ist ein Modell.
- Unterordner mit typischen Namen wie `files`, `stl` oder `3mf` zählen zum
  übergeordneten Ordner.
- Dateien direkt im Wurzelordner sind jeweils ein eigenes Modell.
- Der Titel kommt zunächst vom Ordner- oder Dateinamen und ist in der App änderbar.

### Erkennung von Änderungen

Die Prüfsumme wird nur neu berechnet, wenn Größe oder Änderungszeit abweichen.

| Befund | Reaktion |
|---|---|
| Neuer Pfad, unbekannte Prüfsumme | Datei neu aufnehmen |
| Neuer Pfad, gleiche Prüfsumme, alter Pfad fehlt | als verschoben behandeln, Metadaten behalten |
| Neuer Pfad, gleiche Prüfsumme, alter Pfad existiert | als Duplikat anzeigen |
| Gleicher Pfad, andere Prüfsumme | Inhalt geändert: Abmessungen und Vorschaubild erneuern |
| Pfad fehlt | als fehlend markieren, Metadaten nicht löschen |

- Wird ein Modellordner umbenannt, folgt das Modell seinen Dateien.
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

## Ordner anlegen und hochladen

- Erlaubt sind STL und 3MF bis zur eingestellten Größe.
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
- `models`: Ordnerpfad, Titel, Notizen, Quelle, Lizenz, Zeitstempel
- `files`: Modell, relativer Pfad, Format, Größe, Änderungszeit, Prüfsumme,
  Abmessungen, Vorschaubild, fehlend seit
- `tags`, `model_tags`
- `scans`: Beginn, Ende, Ergebnis, Fehler

## Schritte

1. **Grundgerüst:** SvelteKit, Datenbank, Login, Dockerfile, `compose.yaml`, CI.
   Fertig, wenn `docker compose up` die App startet, der Login funktioniert und die
   CI das Image baut und startet.
2. **Einlesen und Ordneransicht:** Zuordnung, Änderungserkennung, Ordnerbaum,
   Download.
   Fertig, wenn jede Zeile der Tabelle oben durch einen Test abgedeckt ist.
3. **Hinzufügen:** Ordner anlegen, Upload.
   Fertig, wenn Tests Namenskonflikte, abgebrochene Uploads und Pfade außerhalb von
   `/models` abdecken.
4. **3D-Ansicht:** Viewer, Abmessungen, Vorschaubilder.
   Fertig, wenn auch sehr große echte Dateien benutzbar sind.
5. **Finden:** Galerie, Tags, Suche, Filter, Metadaten bearbeiten.
6. **Feinschliff:** Handy-Ansicht, Ansicht für fehlende Dateien und Duplikate,
   Backup-Anleitung.

## Risiken

- **Große Dateien im Browser:** in Schritt 4 mit echten Dateien testen, notfalls
  erst auf Klick laden.
- **Ordnerstruktur passt nicht zur Zuordnungsregel:** in Schritt 2 früh gegen den
  echten Ordner prüfen.
- **Schreibrechte im eingebundenen Ordner:** beim Start prüfen und verständlich melden.
- **Erster Lauf bei großen Sammlungen:** im Hintergrund mit Fortschrittsanzeige.
