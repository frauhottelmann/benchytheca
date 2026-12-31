import { Auth } from './auth.ts';
import type { Config } from './config.ts';
import { openDb, type Db } from './db/index.ts';
import { LoginLimiter } from './login-limiter.ts';

interface Services {
	db: Db;
	auth: Auth;
	loginLimiter: LoginLimiter;
}

let services: Services | undefined;

/** Called once from the server's init hook, never during the build. */
export function startApp(config: Config): void {
	services?.db.$client.close();
	const db = openDb(config.dataDir);
	services = { db, auth: new Auth(db, config.password), loginLimiter: new LoginLimiter() };
}

export function app(): Services {
	if (!services) throw new Error('startApp() has not run');
	return services;
}
