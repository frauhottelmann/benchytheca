# Plan: Benchytheca

Selbst gehostete Bibliothek für 3D-Druck-Modelle, für einen Nutzer. Die App liest
einen bestehenden Ordner mit STL- und 3MF-Dateien ein und macht ihn durchsuchbar,
mit 3D-Ansicht im Browser.

## Entscheidungen

- **Der Ordner ist maßgeblich.** Dateien werden dort abgelegt, umbenannt und
  verschoben, nicht in der App.
- **Die App schreibt nie in den Modellordner.** Er wird nur lesend eingebunden.
  Titel, Notizen, Tags und Vorschaubilder liegen getrennt im Datenordner der App.
- **Technik:** TypeScript mit SvelteKit, SQLite über Drizzle, Volltextsuche mit
  FTS5, three.js für 3D, Tests mit Vitest und Playwright.
- **Betrieb:** Docker ist der vorgesehene Weg, siehe unten.
- **Login:** ein Passwort per Umgebungsvariable.
- **Reverse Proxy und HTTPS gehören nicht zur App.** Das entscheidet jeder, der sie
  betreibt, selbst.

## Funktionen der ersten Version

- Ordner einlesen: beim Start, in festem Abstand und per Knopf
- Galerie mit Vorschaubildern, Volltextsuche, Tag-Filter und Sortierung
- Modellseite mit Titel, Notizen, Quell-Link, Lizenz und Tags
- 3D-Ansicht mit Abmessungen in mm
- Download einzelner Dateien oder des ganzen Modells als ZIP
- Anzeige von Duplikaten und fehlenden Dateien

**Später:** Upload über die App, Modelle manuell zusammenfassen, Druckhistorie,
Sammlungen, „Im Slicer öffnen“, STEP-Dateien, Compose-Beispiel mit Caddy oder
nginx, fertiges Image zum Herunterladen.

**Nicht geplant:** mehrere Nutzer, Teilen, eigenes Slicing.

## Betrieb mit Docker

- Ein Container, ein HTTP-Port, keine weiteren Dienste
- Zwei Volumes: `/models` (nur lesend) und `/data` (Datenbank und Vorschaubilder)
- Konfiguration nur über Umgebungsvariablen: Passwort, öffentliche Adresse,
  Abstand der Läufe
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
- Ist der Wurzelordner leer oder nicht erreichbar, bricht der Lauf ab. Ein nicht
  eingebundenes Laufwerk darf nicht alle Modelle als fehlend markieren.
- Dateien, deren Größe sich noch ändert, werden erst beim nächsten Lauf gelesen.
- Regelmäßige Läufe statt reiner Dateiüberwachung, weil Netzlaufwerke Änderungen
  oft nicht zuverlässig melden.

### Vorschaubilder

1. Eingebettetes Vorschaubild aus der 3MF-Datei, falls vorhanden
2. Sonst erzeugt der Browser das Bild beim ersten Öffnen und speichert es auf dem
   Server
3. Ein Knopf „Fehlende Vorschaubilder erzeugen“ arbeitet den Rest im geöffneten
   Browser ab

## Datenmodell

- `models`: Ordnerpfad, Titel, Notizen, Quelle, Lizenz, Zeitstempel
- `files`: Modell, relativer Pfad, Format, Größe, Änderungszeit, Prüfsumme,
  Abmessungen, Vorschaubild, fehlend seit
- `tags`, `model_tags`
- `scans`: Beginn, Ende, Ergebnis, Fehler

## Schritte

1. **Grundgerüst:** SvelteKit, Datenbank, Login, Dockerfile, `compose.yaml`, CI.
   Fertig, wenn `docker compose up` die App startet, der Login funktioniert und die
   CI das Image baut und startet.
2. **Einlesen:** Zuordnung, Änderungserkennung, einfache Liste, Download.
   Fertig, wenn jede Zeile der Tabelle oben durch einen Test abgedeckt ist.
3. **3D-Ansicht:** Viewer, Abmessungen, Vorschaubilder.
   Fertig, wenn auch sehr große echte Dateien benutzbar sind.
4. **Finden:** Galerie, Tags, Suche, Filter, Metadaten bearbeiten.
5. **Feinschliff:** Handy-Ansicht, Ansicht für fehlende Dateien und Duplikate,
   Backup-Anleitung.

## Risiken

- **Große Dateien im Browser:** in Schritt 3 mit echten Dateien testen, notfalls
  erst auf Klick laden.
- **Ordnerstruktur passt nicht zur Zuordnungsregel:** in Schritt 2 früh gegen den
  echten Ordner prüfen.
- **Erster Lauf bei großen Sammlungen:** im Hintergrund mit Fortschrittsanzeige.
