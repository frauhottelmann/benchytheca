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

	it('uses DATA_DIR', () => {
		const env = { PASSWORD: 'x', DATA_DIR: '/data' };
		expect(readConfig(env, { requireOrigin: false }).dataDir).toBe('/data');
	});
});
