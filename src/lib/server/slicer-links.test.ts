import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { orcaSlicerLink, plainName, SlicerLinks } from './slicer-links.ts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('gives access to one model for ten minutes', () => {
	const links = new SlicerLinks();
	const first = links.create(1);
	const second = links.create(2);
	expect(first).toMatch(/^[\w-]{43}$/);
	expect(links.find(first)).toBe(1);
	expect(links.find(second)).toBe(2);
	expect(links.find('')).toBeUndefined();
	expect(links.find(first.slice(1))).toBeUndefined();

	vi.advanceTimersByTime(10 * 60_000 - 1);
	expect(links.find(first)).toBe(1);
	vi.advanceTimersByTime(1);
	expect(links.find(first)).toBeUndefined();
	links.create(3);
	expect(links.find(second)).toBeUndefined();
});

it('uses names that need no encoding', () => {
	expect(plainName('Größe 2 (neu).STL')).toBe('Grosse_2_neu.STL');
	expect(plainName('a.b-c_d.step')).toBe('a.b-c_d.step');
	expect(plainName('50% #1?&name=x.3mf')).toBe('50_1_name_x.3mf');
	expect(plainName('部品.stp')).toBe('model.stp');
});

it('survives being decoded once, as OrcaSlicer does', () => {
	const link = orcaSlicerLink('http://192.168.1.10:3000', 'KEY', 'Größe 100%.stl');
	expect(link).toMatch(/^orcaslicer:\/\/open\?file=[^/?#&]+$/);
	const address = decodeURIComponent(link.slice('orcaslicer://open?file='.length));
	expect(address).toBe('http://192.168.1.10:3000/slicer/KEY/Grosse_100.stl');
	expect(new URL(address).href).toBe(address);
});
