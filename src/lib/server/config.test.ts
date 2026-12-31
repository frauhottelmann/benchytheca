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

	it('uses DATA_DIR', () => {
		const env = { PASSWORD: 'x', DATA_DIR: '/data' };
		expect(readConfig(env, { requireOrigin: false }).dataDir).toBe('/data');
	});
});
