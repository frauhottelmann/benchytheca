import { resolve } from 'node:path';

export interface Config {
	password: string;
	dataDir: string;
}

/** A problem the person running the app can fix; shown without a stack trace. */
export class ConfigError extends Error {}

export function readConfig(env: NodeJS.ProcessEnv, options: { requireOrigin: boolean }): Config {
	if (!env.PASSWORD) {
		throw new ConfigError('PASSWORD is missing. Set it to the password for signing in.');
	}
	// Without ORIGIN the Node adapter assumes https, which breaks forms served over plain http.
	if (options.requireOrigin && !env.ORIGIN) {
		throw new ConfigError(
			'ORIGIN is missing. Set it to the address you open the app at, for example http://192.168.1.10:3000.'
		);
	}
	return {
		password: env.PASSWORD,
		dataDir: resolve(env.DATA_DIR || 'data')
	};
}
