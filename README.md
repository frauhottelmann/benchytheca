# Benchytheca

A self-hosted library for 3D printing models. The planned features and steps are described in [PLAN.md](PLAN.md).

The app scans your model folder, shows its structure, and lets you download files and folders, upload models and create folders. It shows models in 3D with their dimensions and creates preview images. You can add titles, tags, notes, sources and licenses, and search and filter by them. Several users with different roles can share one library.

The interface is available in English and German. It follows the browser language unless you pick one in the app, and it follows the light or dark setting of your system.

## Run with Docker

The image is available for Intel and AMD processors and for 64-bit ARM, for example a Raspberry Pi.

1. Create a folder for the app and download these two files into it. If you have cloned the repository, `cp .env.example .env` is enough.

   ```bash
   curl -fLO https://raw.githubusercontent.com/frauhottelmann/benchytheca/main/compose.yaml
   ```

   ```bash
   curl -fL -o .env https://raw.githubusercontent.com/frauhottelmann/benchytheca/main/.env.example
   ```

2. Set at least `PASSWORD`, `MODELS_PATH` and `ORIGIN` in `.env`. The model folder should already exist.

3. Start the app:

   ```bash
   docker compose up --detach
   ```

The app is then available at the address you set as `ORIGIN`, by default <http://localhost:3000>. Sign in as `admin` with the password from `PASSWORD`.

If signing in fails with "Something went wrong", `ORIGIN` does not match the address in the browser. It has to be exactly the same, including `http://` or `https://` and the port, and without a `/` at the end. Run `docker compose up --detach` after changing it.

To build the image from the source code instead, clone the repository and run `docker compose up --build --detach`.

### Settings

| Variable              | Meaning                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------- |
| `PASSWORD`            | First password of the user `admin`. It has no effect after the first start.             |
| `MODELS_PATH`         | Folder with the models on the host                                                      |
| `ORIGIN`              | Address in the browser, for example `http://192.168.1.10:3000`                          |
| `SCAN_INTERVAL`       | Minutes between two scans, 15 by default. 0 scans only at startup and on demand.        |
| `MAX_UPLOAD_SIZE`     | Largest file that can be uploaded, in MB, 2000 by default                               |
| `BENCHYTHECA_VERSION` | Version of the image, for example `1.2.3` or `1.2`, `latest` by default                 |
| `PORT`                | Port on the host                                                                        |
| `PUID` / `PGID`       | User and group the app runs as. They need write access to the model folder for uploads. |

The app keeps its database in the Docker volume `data`.

### Users

Admins find "Manage users" under their own name at the top of the page. The app creates a first password for each new user, which they have to replace when they sign in for the first time.

|                                                 | Viewer | Editor | Admin |
| ----------------------------------------------- | ------ | ------ | ----- |
| View, search and download models                | yes    | yes    | yes   |
| Keep personal notes, collections, printed marks | yes    | yes    | yes   |
| Upload, create folders, scan, edit details      |        | yes    | yes   |
| See missing files and duplicates, clean them up |        | yes    | yes   |
| Rename, move, delete, restore                   |        | yes    | yes   |
| Group files into objects                        |        | yes    | yes   |
| Empty the trash                                 |        |        | yes   |
| Manage users                                    |        |        | yes   |

- Notes are personal and not shown to anyone else in the app. Titles, tags, sources and licenses are shared.
- Every user can turn on a second factor in their account. Signing in then also asks for a code from an authenticator app. The clock of the server has to be right for this.
- Someone who has lost their password or second factor can ask an admin to reset it. If the only admin is locked out, this command creates a new password and turns the second factor off. For an admin with another name, add the name at the end.

  ```bash
  docker compose exec benchytheca node reset-password.ts
  ```

### How scanning works

- The app shows STL, 3MF and STEP files (`.step`, `.stp`). Scanning never changes your files.
- Moved and renamed files are recognized by their content. Files that disappear are marked as missing.
- Hidden files and folders, system folders of NAS devices such as `@eaDir`, and symbolic links are ignored.
- If the model folder is unreachable or suddenly empty, for example because a drive is not mounted, nothing is changed.

### Uploading and creating folders

- If a name is already taken, nothing is overwritten and the app suggests a free name.
- If a file with the same content is already in the library, the app shows where it is. You can still save another copy.
- Unfinished uploads are named `.benchytheca-upload-…`. The app removes them itself, after a crash with the first scan after a day.
- If the app cannot write to the model folder, it hides uploads, new folders and everything else that changes files, and says why in the log (`docker compose logs`). To turn all of this off on purpose, add `:ro` after `/models` in `compose.yaml`.

### Renaming, moving and deleting

- Select files and folders in the folder view, or open "Manage" on the page of a model or folder. Titles, tags and notes stay with the files.
- Nothing is ever overwritten. If a name is taken, the app suggests a free one. The extension of a file cannot be changed.
- Deleted files go to the hidden folder `.benchytheca-trash` in the model folder, so they still take up space. They can be restored from the trash, together with their titles, tags and notes.
- What has been in the trash for more than 30 days is deleted for good by the next scan. An admin can also do that earlier. To keep files longer, restore them.
- Deleting or moving a folder includes files that the app does not show, such as photos. The app tells you how many there are before you delete.
- Files can only be moved within one drive. If you mount another drive as a subfolder of `/models`, the app cannot move files there or delete files on it.

### Searching and organizing

- "All models" shows a gallery that can be searched, sorted and filtered by folder, tags, format, collection and whether you have printed the model. The search also finds parts of words, in titles, file and folder names, tags, notes and sources.
- Titles, tags, notes, sources and licenses are kept in the database. Editing them does not change your files, and moved or renamed files keep them.

- The folder view tells you about missing files and duplicates. You can remove entries of missing files, which also removes their title, tags and the notes of all users. Copies of duplicates can be moved to the trash, but never the last one.

### 3D view and preview images

- STL, 3MF and STEP files are displayed in the browser. STEP requires Chrome or Edge 114, Firefox 121, Safari 17.2, or later, and loads about 5 to 7 MB once for the conversion.
- Preview images come from the 3MF file if it contains one. Otherwise the browser creates them, either when you open a model or for all models with "Generate previews". They are kept in the data folder.
- Files above 100 MB are only loaded when you ask for it.
- Colors in 3MF files are not shown.

### Objects

- An object groups files that belong together, such as the parts of a printer. To create one, select files or folders in the folder view and choose "Manage selected", or choose "Manage" in a folder to take all of its models.
- The gallery and the search show an object once instead of each of its files. It is found by its own title, tags, notes and source and by those of its files. The folder view still shows every file.
- Files are not moved, and a file can only belong to one object. An object can be downloaded as a ZIP.
- Dissolving an object removes its own title, tags and the notes of all users on it. The files and their details are kept. An object also disappears when its last file is taken out or deleted for good.

### Collections

- A collection is a personal list of models and objects, for example "Gifts" or "To print". Nobody else sees your collections, and every role can have them.
- Add a model or object on its page under "Add to a collection", or select files and folders in the folder view and choose "Collect selected". The gallery can be filtered by collection.
- Taking something out of a collection or deleting the collection does not change any files.

### Printed models

- Tick "Printed" on the page of a model to mark it. Today is filled in as the date, which can be changed, or left empty if you do not know it. Only the last print counts.
- The gallery marks printed models, and an object shows how many of its files you have printed. Nobody else sees your marks.

### Opening models in a slicer

- **OrcaSlicer:** "Open in OrcaSlicer" on the page of a model starts OrcaSlicer on your computer, which then downloads the file. For this, `ORIGIN` must be an address that your computer can reach. The link is valid for ten minutes and for this one file only, without signing in. On Linux, the AppImage does not register itself for such links, so the button only works with the Flatpak or after you have set that up yourself. If a proxy in front of the app asks for a sign-in of its own, exclude `/slicer/` from it.
- **PrusaSlicer:** It only accepts links from a few websites such as Printables, so there is no button for it. Download the file and open it. If PrusaSlicer is the default program for STL, 3MF and STEP files, you can tell most browsers to open downloads of these types automatically.

### Behind a reverse proxy

You can use any proxy. Set `ORIGIN` to the public address, for example `https://models.example.com`. Many proxies limit the size of uploads on their own, nginx for example to 1 MB (`client_max_body_size`).

After ten failed attempts to sign in, the app blocks an address for 15 minutes. Behind a proxy it only sees the address of the proxy, so the block applies to everyone. To avoid this, add the line `ADDRESS_HEADER: X-Forwarded-For` under `environment` in `compose.yaml`, but only if the app can be reached through the proxy alone.

### Example with Caddy

[`examples/caddy`](examples/caddy) adds [Caddy](https://caddyserver.com) to the setup. Caddy gets and renews the HTTPS certificate by itself. You need:

- a domain such as `models.example.com` that points to your computer
- ports 80 and 443, free on the computer and reachable from the internet, so that the certificate can be issued
- Docker Compose 2.24.4 or later

1. Unless you have cloned the repository, download [`compose.yaml`](examples/caddy/compose.yaml) and [`Caddyfile`](examples/caddy/Caddyfile) into a subfolder `examples/caddy`.

2. Add these lines to `.env`. On Windows, separate the two files with `;` instead of `:`.

   ```bash
   COMPOSE_FILE=compose.yaml:examples/caddy/compose.yaml
   DOMAIN=models.example.com
   ```

3. Start everything:

   ```bash
   docker compose up --detach
   ```

The app is then available at `https://models.example.com`. `ORIGIN` and `PORT` in `.env` no longer have an effect, as the app can only be reached through Caddy. The example also sets `ADDRESS_HEADER`, so wrong passwords only block the device they come from. All other commands in this README stay the same.

Your library is then open to the internet and protected only by the passwords of its users. Choose long ones and turn on the second factor.

To use it only in your home network, set `DOMAIN` to a name ending in `.home.arpa` or `.internal` that your router resolves to the computer. Caddy then issues a certificate itself, which browsers warn about until you [install its root certificate](https://caddyserver.com/docs/running#local-https-with-docker) on your devices.

## Backup

There are two things to back up. With the Caddy example, the certificates do not need a backup, as Caddy requests new ones.

- **Your model folder** (`MODELS_PATH`). These are ordinary files, so include them in the backup you already have.
- **The Docker volume `data`.** It contains the preview images and the database with users, titles, notes, collections, printed marks, tags, sources and licenses. Keep the backup safe, as it also contains the secrets of second factors.

Run the following commands in the folder with `compose.yaml`. The app has to be stopped briefly, as copying a database that is in use can damage the copy.

1. Stop the app:

   ```bash
   docker compose stop
   ```

2. Save the volume to a file:

   ```bash
   docker compose run --rm -T benchytheca sh -c 'cd /data && tar -czf - *' > benchytheca-backup.tar.gz
   ```

3. Start the app again:

   ```bash
   docker compose start
   ```

4. Check that the backup is readable and contains `benchytheca.db`:

   ```bash
   tar -tzf benchytheca-backup.tar.gz
   ```

Keep the file on another device, together with a copy of `.env`.

### Restoring

This also works on a new computer. Put the model folder and `.env` in place first and adjust `MODELS_PATH` if needed.

1. Remove the container. The volume stays:

   ```bash
   docker compose down
   ```

2. Replace the content of the volume with the backup. **This deletes the current database:**

   ```bash
   docker compose run --rm -T benchytheca sh -c 'rm -rf /data/* && tar -C /data -xzf -' < benchytheca-backup.tar.gz
   ```

3. Start the app:

   ```bash
   docker compose up --detach
   ```

The next scan compares the restored database with the model folder. Files that were moved since the backup are recognized by their content and keep their titles and tags. Files that were deleted or restored since then may not match the list in the trash. They are still in `.benchytheca-trash` in the model folder.

### Updating

Download the new version and restart the app:

```bash
docker compose pull
```

```bash
docker compose up --detach
```

If you build the image yourself, run `git pull` and `docker compose up --build --detach` instead.

If the new version has to change the database, the app first saves a copy of it in the folder `backups` of the volume `data` and keeps the last three copies. If that fails, for example because the drive is full, the app does not start and leaves the database as it is. The reason is in the log (`docker compose logs`).

These copies are on the same drive and do not contain your models or the preview images, so they do not replace the [backup](#backup) above.

If your version did not have users yet, sign in as `admin` with the password you have used so far. The notes in the library belong to this user.

### Going back to the previous version

An older version may not be able to read a database that a newer one has changed, so it needs the copy from before the update. Everything entered in the app since then is lost, such as titles, notes and users.

1. List the copies with their dates. The number in the name is the state of the database, not the version of the app:

   ```bash
   docker compose run --rm -T benchytheca ls -l /data/backups
   ```

2. Remove the container. The volume stays:

   ```bash
   docker compose down
   ```

3. Replace the database with the copy, here `benchytheca-schema-5.db`. **This deletes the current database:**

   ```bash
   docker compose run --rm -T benchytheca sh -c 'cd /data && cp backups/benchytheca-schema-5.db restored.db && rm -f benchytheca.db-wal benchytheca.db-shm && mv restored.db benchytheca.db'
   ```

4. Set `BENCHYTHECA_VERSION` in `.env` to the version you used before and start the app:

   ```bash
   docker compose up --detach
   ```

## Development

You need Node.js 22.18 or later.

```bash
npm install
```

```bash
npm run dev
```

`npm run dev` reads `.env` as well. It stores its data in the `data` folder and reads models from `models`, unless you set `DATA_DIR` and `MODELS_DIR`.

| Command               | Purpose                                                         |
| --------------------- | --------------------------------------------------------------- |
| `npm run check`       | Check types                                                     |
| `npm run lint`        | Check formatting, `npm run format` fixes it                     |
| `npm test`            | Unit tests                                                      |
| `npm run test:e2e`    | Browser tests in Chromium, Firefox and WebKit                   |
| `npm run db:generate` | Create a migration after changing `src/lib/server/db/schema.ts` |

### Publishing a version

Create a tag such as `v1.2.3` on `main`, in Git or as a release on GitHub. GitHub then runs all tests and publishes the image on `ghcr.io` under this version. After the very first time, check in the settings of the package that it is public.

The app sends its licenses page at `/licenses`. It includes the notice and license texts for Open CASCADE Technology, which displays STEP files and is covered by the LGPL 2.1 with an exception.

Run `npx playwright install` once before the browser tests. They create their own model files in `test-data/models`.

## License

Benchytheca is available under the [MIT License](LICENSE). The parts it is built on have their own licenses. The app shows those of the parts it sends to the browser under "Licenses".
