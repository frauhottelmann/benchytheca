import { expect, it } from 'vitest';
import { pickLocale } from './i18n.ts';

it.each([
	['de-DE,de;q=0.9,en;q=0.8', 'de'],
	['de-AT', 'de'],
	['en-US,en;q=0.9,de;q=0.8', 'en'],
	['en;q=0.5, de;q=0.9', 'de'],
	['fr-FR,fr;q=0.9,de;q=0.5,en;q=0.3', 'de'],
	['de;q=0, fr', 'en'],
	['fr', 'en'],
	['constructor', 'en'],
	['*', 'en'],
	['', 'en'],
	[null, 'en']
])('%s -> %s', (header, locale) => {
	expect(pickLocale(header)).toBe(locale);
});
