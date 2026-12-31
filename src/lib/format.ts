import type { Locale } from './i18n.ts';

export function formatSize(bytes: number, locale: Locale): string {
	const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte'];
	let unit = 0;
	while (bytes >= 1000 && unit < units.length - 1) {
		bytes /= 1000;
		unit++;
	}
	return new Intl.NumberFormat(locale, {
		style: 'unit',
		unit: units[unit],
		maximumFractionDigits: unit < 2 ? 0 : 1
	}).format(bytes);
}

export function formatAgo(seconds: number, locale: Locale): string {
	const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
	if (seconds < 60) return format.format(0, 'second');
	if (seconds < 3600) return format.format(-Math.round(seconds / 60), 'minute');
	if (seconds < 86400) return format.format(-Math.round(seconds / 3600), 'hour');
	return format.format(-Math.round(seconds / 86400), 'day');
}

/** Millimetres along X, Y and Z */
export function formatDimensions(dimensions: number[], locale: Locale): string {
	const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
	return `${dimensions.map((value) => format.format(value)).join(' × ')} mm`;
}
