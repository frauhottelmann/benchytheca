import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { login, modelsDir, scan } from './helpers.ts';

let folder: string;
let dir: string;

test.beforeEach(async ({ page }) => {
	folder = `Test ${randomUUID()}`;
	dir = join(modelsDir, folder);
	await mkdir(join(dir, 'Ziel'), { recursive: true });
	await writeFile(join(dir, 'eins.stl'), `${folder} 1`);
	await writeFile(join(dir, 'zwei.stl'), `${folder} 2`);
	await writeFile(join(dir, 'drei.stl'), `${folder} 3`);
	await writeFile(join(dir, 'Ziel/zwei.stl'), `${folder} anders`);
	await writeFile(join(dir, 'Ziel/foto.jpg'), `${folder} foto`);
	await page.goto('/login');
	await login(page);
	await expect(page).toHaveURL('/folders');
	await scan(page);
});

test.afterEach(async ({ page }) => {
	await rm(dir, { recursive: true, force: true });
	await page.goto('/trash');
	const entries = inTrash(page, folder);
	const count = await entries.count();
	if (!count) return;
	for (let n = 0; n < count; n++) await entries.nth(n).getByRole('checkbox').check();
	await page.getByRole('checkbox', { name: 'Die Auswahl endgültig löschen' }).check();
	await page.getByRole('button', { name: 'Endgültig löschen' }).click();
	await expect(entries).toHaveCount(0);
});

const inTrash = (page: Page, text: string) =>
	page.getByRole('list', { name: 'Papierkorb' }).getByRole('listitem').filter({ hasText: text });
const names = (page: Page) => page.locator('tbody .name');
const openFolder = (page: Page) => page.goto(`/folders/${encodeURIComponent(folder)}`);
const select = (page: Page, name: string) =>
	page.getByRole('checkbox', { name: `${name} auswählen`, exact: true }).check();
const organize = (page: Page) => page.getByRole('button', { name: 'Auswahl verwalten' }).click();

test('can be reloaded after leaving a page that came from a form', async ({ page, baseURL }) => {
	await openFolder(page);
	await select(page, 'eins.stl');
	await organize(page);
	await expect(page.getByRole('heading', { name: 'Verwalten', exact: true })).toBeVisible();
	await page.getByRole('link', { name: 'Alle Modelle' }).click();
	await expect(page.getByRole('heading', { name: 'Alle Modelle' })).toBeVisible();
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Alle Modelle' })).toBeVisible();

	// What Safari sends in this case, for the other browsers
	const send = (address: string) =>
		page.request.post(address, {
			headers: { origin: baseURL!, accept: 'text/html' },
			form: { model: '1' },
			maxRedirects: 0
		});
	const response = await send('/search?q=x');
	expect(response.status()).toBe(303);
	expect(response.headers().location).toBe('/search?q=x');
	expect((await send('/search?/unknown')).status()).toBe(403);
});

for (const javaScriptEnabled of [true, false]) {
	test(`moves, deletes and restores, JavaScript ${javaScriptEnabled ? 'on' : 'off'}`, async ({
		browser,
		baseURL
	}) => {
		const context = await browser.newContext({ baseURL, locale: 'de-DE', javaScriptEnabled });
		const page = await context.newPage();
		await page.goto('/login');
		await login(page);
		await expect(page).toHaveURL('/folders');

		await openFolder(page);
		await select(page, 'eins.stl');
		await select(page, 'zwei.stl');
		await organize(page);
		await expect(page.getByRole('list', { name: 'Auswahl' }).getByRole('listitem')).toHaveCount(2);
		await page.getByLabel('Zielordner').selectOption(`${folder}/Ziel`);
		await page.getByRole('button', { name: 'Verschieben' }).click();

		// One works, the other stays selected with a way out
		await expect(page.getByRole('alert')).toContainText(`${folder}/zwei.stl: Diesen Namen gibt es`);
		await expect(page.getByRole('list', { name: 'Auswahl' }).getByRole('listitem')).toHaveCount(1);
		expect((await readdir(join(dir, 'Ziel'))).sort()).toEqual(['eins.stl', 'foto.jpg', 'zwei.stl']);
		await expect(page.getByLabel('Zielordner').locator('option:checked')).toHaveText(
			`${folder}/Ziel`
		);
		await page.getByRole('button', { name: 'Unter freiem Namen verschieben' }).click();
		await expect(page.getByRole('heading', { name: 'zwei (2).stl' })).toBeVisible();
		expect(await readFile(join(dir, 'Ziel/zwei (2).stl'), 'utf8')).toBe(`${folder} 2`);

		await openFolder(page);
		await select(page, 'Ziel');
		await organize(page);
		await expect(page.getByText('Darin ist auch eine Datei, die die App nicht')).toBeVisible();
		await page.getByRole('button', { name: 'In den Papierkorb' }).click();
		await expect(names(page)).toHaveText([/drei/]);
		expect(existsSync(join(dir, 'Ziel'))).toBe(false);

		await page.getByRole('link', { name: /^Papierkorb: / }).click();
		const entry = inTrash(page, `${folder}/Ziel`);
		await expect(entry).toContainText('Ordner mit 3 Modellen');
		await expect(entry).toContainText('von admin');
		await entry.getByRole('checkbox').check();
		await page.getByRole('button', { name: 'Wiederherstellen' }).click();
		await expect(entry).toHaveCount(0);
		expect((await readdir(join(dir, 'Ziel'))).sort()).toEqual([
			'eins.stl',
			'foto.jpg',
			'zwei (2).stl',
			'zwei.stl'
		]);
		await context.close();
	});
}

test('renames a file and a folder', async ({ page }) => {
	await openFolder(page);
	await page.getByRole('link', { name: 'eins.stl', exact: true }).click();
	await page.getByText('Bearbeiten').click();
	await page.getByLabel('Titel').fill('Mein Titel');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('heading', { name: 'Mein Titel' })).toBeVisible();

	await page.getByRole('link', { name: 'Verwalten' }).click();
	await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('eins');
	await page.getByRole('textbox', { name: 'Name' }).fill('zwei');
	await page.getByRole('button', { name: 'Umbenennen' }).click();
	await expect(page.getByRole('alert')).toContainText('Diesen Namen gibt es hier schon');
	await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('zwei (2)');
	await page.getByRole('textbox', { name: 'Name' }).fill('Größer');
	await page.getByRole('button', { name: 'Umbenennen' }).click();
	await expect(page.getByRole('heading', { name: 'Mein Titel' })).toBeVisible();
	await expect(page.getByText('Größer.stl')).toBeVisible();

	await page.goto(`/folders/${encodeURIComponent(folder)}/Ziel`);
	await page.getByRole('link', { name: 'Verwalten' }).click();
	await page.getByRole('textbox', { name: 'Name' }).fill('Neues Ziel');
	await page.getByRole('button', { name: 'Umbenennen' }).click();
	await page.getByRole('main').getByRole('link', { name: 'Neues Ziel' }).click();
	await expect(names(page)).toHaveText([/zwei/]);
	expect((await readdir(dir)).sort()).toEqual(
		['Größer.stl', 'Neues Ziel', 'drei.stl', 'zwei.stl'].sort()
	);

	// The app and the disk agree, so a scan finds nothing missing
	await page.goto('/folders');
	await scan(page);
	await openFolder(page);
	await expect(names(page)).toHaveText([/drei/, /Mein Titel/, /zwei/]);
	await expect(page.getByText('Fehlt')).toHaveCount(0);
});

test('deletes copies, but not the last one', async ({ page }) => {
	await writeFile(join(dir, 'kopie.stl'), `${folder} 1`);
	await page.goto('/folders');
	await scan(page);
	await page.goto('/duplicates');
	await select(page, `${folder}/eins.stl`);
	await select(page, `${folder}/kopie.stl`);
	await page.getByRole('button', { name: 'In den Papierkorb' }).click();
	await expect(page.getByRole('alert')).toContainText('Das ist die letzte Kopie.');
	expect(existsSync(join(dir, 'eins.stl'))).toBe(false);
	expect(existsSync(join(dir, 'kopie.stl'))).toBe(true);

	await page.goto('/trash');
	await inTrash(page, `${folder}/eins.stl`).getByRole('checkbox').check();
	// Nothing happens without a confirmation
	await page.getByRole('button', { name: 'Endgültig löschen' }).click();
	await page.reload();
	await expect(inTrash(page, `${folder}/eins.stl`)).toHaveCount(1);
});

test('fits on a phone', async ({ page }) => {
	await page.goto(`/folders/${encodeURIComponent(folder)}/Ziel`);
	await select(page, 'zwei.stl');
	await organize(page);
	await page.getByRole('button', { name: 'In den Papierkorb' }).click();
	await expect(page).toHaveURL(/Ziel$/);
	await page.setViewportSize({ width: 360, height: 740 });
	for (const path of ['/trash', `/folders/${encodeURIComponent(folder)}`]) {
		await page.goto(path);
		const width = await page.evaluate(() => document.documentElement.scrollWidth);
		expect(width, path).toBeLessThanOrEqual(360);
	}
	await select(page, 'eins.stl');
	await organize(page);
	await expect(page.getByRole('heading', { name: 'Löschen', exact: true })).toBeVisible();
	const width = await page.evaluate(() => document.documentElement.scrollWidth);
	expect(width).toBeLessThanOrEqual(360);
});
