import { describe, expect, it } from 'vitest';
import { readConfig } from './config.ts';

describe('readConfig', () => {
	it('requires a password', () => {
		expect(() => readConfig({ PASSWORD: '' }, { requireOrigin: false })).toThrow(/PASSWORD/);
	});

	it('requires ORIGIN only when asked to', () => {
		expect(() => readConfig({ PASSWORD: 'x' }, { requireOrigin: true })).toThrow(/ORIGIN/);
		expect(readConfig({ PASSWORD: 'x' }, { requireOrigin: false }).password).toBe('x');
	});

	it('checks SCAN_INTERVAL', () => {
		const read = (SCAN_INTERVAL?: string) =>
			readConfig({ PASSWORD: 'x', SCAN_INTERVAL }, { requireOrigin: false }).scanInterval;
		expect(read()).toBe(15);
		expect(read('0')).toBe(0);
		expect(() => read('often')).toThrow(/SCAN_INTERVAL/);
		expect(() => read('-1')).toThrow(/SCAN_INTERVAL/);
	});

	it('reads MAX_UPLOAD_SIZE as megabytes', () => {
		const read = (MAX_UPLOAD_SIZE?: string) =>
			readConfig({ PASSWORD: 'x', MAX_UPLOAD_SIZE }, { requireOrigin: false }).maxUploadSize;
		expect(read()).toBe(2_000_000_000);
		expect(read('5')).toBe(5_000_000);
		expect(() => read('0')).toThrow(/MAX_UPLOAD_SIZE/);
		expect(() => read('5M')).toThrow(/MAX_UPLOAD_SIZE/);
	});

	it('uses DATA_DIR', () => {
		const env = { PASSWORD: 'x', DATA_DIR: '/data' };
		expect(readConfig(env, { requireOrigin: false }).dataDir).toBe('/data');
	});
});
