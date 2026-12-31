# Benchytheca

Selbst gehostete Bibliothek für 3D-Druck-Modelle. Der Funktionsumfang und die geplanten Schritte stehen in [PLAN.md](PLAN.md).

**Stand:** Schritt 1, das Grundgerüst. Man kann sich anmelden, Modelle werden noch nicht eingelesen.

## Starten mit Docker

1. Lege die Konfiguration an:

   ```bash
   cp .env.example .env
   ```

2. Trage in `.env` mindestens `PASSWORD`, `MODELS_PATH` und `ORIGIN` ein. Der Modellordner sollte schon existieren.

3. Baue und starte die App:

   ```bash
   docker compose up --build --detach
   ```

Danach läuft sie unter der Adresse aus `ORIGIN`, standardmäßig <http://localhost:3000>.

### Einstellungen

| Variable        | Bedeutung                                                                     |
| --------------- | ----------------------------------------------------------------------------- |
| `PASSWORD`      | Passwort für die Anmeldung. Eine Änderung beendet alle bestehenden Sitzungen. |
| `MODELS_PATH`   | Ordner mit den Modellen auf dem Host                                          |
| `ORIGIN`        | Adresse im Browser, zum Beispiel `http://192.168.1.10:3000`                   |
| `PORT`          | Port auf dem Host                                                             |
| `PUID` / `PGID` | Benutzer und Gruppe, unter denen die App läuft                                |

Datenbank und Einstellungen der App liegen im Docker-Volume `data`.

### Hinter einem Reverse Proxy

Der Proxy ist frei wählbar. Setze `ORIGIN` auf die öffentliche Adresse, zum Beispiel `https://modelle.example.com`.

Nach zehn falschen Passwörtern sperrt die App eine Adresse für eine Viertelstunde. Hinter einem Proxy sieht sie nur dessen Adresse, sodass die Sperre für alle gilt. Ergänze deshalb in `compose.yaml` unter `environment` die Zeile `ADDRESS_HEADER: X-Forwarded-For`, aber nur, wenn die App ausschließlich über den Proxy erreichbar ist.

## Entwickeln

Voraussetzung ist Node.js ab 22.17.

```bash
npm install
```

```bash
npm run dev
```

`npm run dev` liest ebenfalls `.env`. Die Daten landen dann im Ordner `data`.

| Befehl                | Zweck                                                                    |
| --------------------- | ------------------------------------------------------------------------ |
| `npm run check`       | Typen prüfen                                                             |
| `npm run lint`        | Formatierung prüfen, `npm run format` korrigiert sie                     |
| `npm test`            | Unit-Tests                                                               |
| `npm run test:e2e`    | Browser-Tests in Chromium, Firefox und WebKit                            |
| `npm run db:generate` | Migration erzeugen, nachdem `src/lib/server/db/schema.ts` geändert wurde |

Für die Browser-Tests einmalig `npx playwright install` ausführen.
