import { resolve } from 'node:path';

export interface Config {
	password: string;
	dataDir: string;
	modelsDir: string;
	/** Minutes between two scans, 0 for none */
	scanInterval: number;
	/** Bytes */
	maxUploadSize: number;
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
	const scanInterval = Number(env.SCAN_INTERVAL || 15);
	// setTimeout cannot wait longer than about 24 days
	if (!(scanInterval >= 0 && scanInterval <= 30_000)) {
		throw new ConfigError('SCAN_INTERVAL must be a number of minutes from 0 to 30000.');
	}
	const maxUploadSize = Number(env.MAX_UPLOAD_SIZE || 2000);
	if (!(maxUploadSize > 0 && maxUploadSize <= 1_000_000)) {
		throw new ConfigError('MAX_UPLOAD_SIZE must be a number of megabytes from 1 to 1000000.');
	}
	return {
		password: env.PASSWORD,
		dataDir: resolve(env.DATA_DIR || 'data'),
		modelsDir: resolve(env.MODELS_DIR || 'models'),
		scanInterval,
		maxUploadSize: maxUploadSize * 1_000_000
	};
}
