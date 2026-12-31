# Benchytheca

A self-hosted library for 3D printing models. The planned features and steps are described in [PLAN.md](PLAN.md) (in German).

**Status:** step 1, the app skeleton. You can sign in, but models are not scanned yet.

The interface is available in English and German. It follows the browser language unless you pick one in the app, and it follows the light or dark setting of your system.

## Run with Docker

1. Create the configuration:

   ```bash
   cp .env.example .env
   ```

2. Set at least `PASSWORD`, `MODELS_PATH` and `ORIGIN` in `.env`. The model folder should already exist.

3. Build and start the app:

   ```bash
   docker compose up --build --detach
   ```

The app is then available at the address you set as `ORIGIN`, by default <http://localhost:3000>.

### Settings

| Variable        | Meaning                                                          |
| --------------- | ---------------------------------------------------------------- |
| `PASSWORD`      | Password for signing in. Changing it ends all existing sessions. |
| `MODELS_PATH`   | Folder with the models on the host                               |
| `ORIGIN`        | Address in the browser, for example `http://192.168.1.10:3000`   |
| `PORT`          | Port on the host                                                 |
| `PUID` / `PGID` | User and group the app runs as                                   |

The app keeps its database in the Docker volume `data`.

### Behind a reverse proxy

You can use any proxy. Set `ORIGIN` to the public address, for example `https://models.example.com`.

After ten wrong passwords, the app blocks an address for 15 minutes. Behind a proxy it only sees the address of the proxy, so the block applies to everyone. To avoid this, add the line `ADDRESS_HEADER: X-Forwarded-For` under `environment` in `compose.yaml`, but only if the app can be reached through the proxy alone.

## Development

You need Node.js 22.17 or later.

```bash
npm install
```

```bash
npm run dev
```

`npm run dev` reads `.env` as well. It stores its data in the `data` folder.

| Command               | Purpose                                                         |
| --------------------- | --------------------------------------------------------------- |
| `npm run check`       | Check types                                                     |
| `npm run lint`        | Check formatting, `npm run format` fixes it                     |
| `npm test`            | Unit tests                                                      |
| `npm run test:e2e`    | Browser tests in Chromium, Firefox and WebKit                   |
| `npm run db:generate` | Create a migration after changing `src/lib/server/db/schema.ts` |

Run `npx playwright install` once before the browser tests.
