import { Auth } from './auth.ts';
import type { Config } from './config.ts';
import { openDb, type Db } from './db/index.ts';
import { completeIndex } from './library/search-index.ts';
import { Scanner } from './library/scanner.ts';
import { SlicerLinks } from './slicer-links.ts';
import { prepareFirstAdmin } from './users.ts';

interface Services {
	db: Db;
	auth: Auth;
	scanner: Scanner;
	slicerLinks: SlicerLinks;
	modelsDir: string;
	dataDir: string;
	maxUploadSize: number;
}

let services: Services | undefined;

/** Called once from the server's init hook, never during the build. */
export async function startApp(config: Config): Promise<void> {
	stopApp();
	const db = openDb(config.dataDir);
	await prepareFirstAdmin(db, config.password);
	completeIndex(db);
	const scanner = new Scanner(db, config.modelsDir, config.dataDir, config.scanInterval);
	services = {
		db,
		auth: new Auth(db),
		scanner,
		slicerLinks: new SlicerLinks(),
		modelsDir: config.modelsDir,
		dataDir: config.dataDir,
		maxUploadSize: config.maxUploadSize
	};
	scanner.request();
}

export function stopApp(): void {
	services?.scanner.stop();
	services?.db.$client.close();
	services = undefined;
}

export function app(): Services {
	if (!services) throw new Error('startApp() has not run');
	return services;
}
