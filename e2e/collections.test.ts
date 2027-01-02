import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { login, modelsDir, scan } from './helpers.ts';

let word: string;
let folder: string;

test.beforeEach(async ({ page }) => {
	word = randomUUID().slice(0, 8);
	folder = `Test ${word}`;
	await mkdir(join(modelsDir, folder, 'Teile'), { recursive: true });
	for (const name of ['vase.stl', 'Teile/achse.stl', 'Teile/rad.stl']) {
		await writeFile(join(modelsDir, folder, name), `${word} ${name}`);
	}
	await page.goto('/login');
	await login(page);
	await expect(page).toHaveURL('/folders');
	await scan(page);
});

test.afterEach(() => rm(join(modelsDir, folder), { recursive: true, force: true }));

const cards = (page: Page, list: string) =>
	page.getByRole('list', { name: list, exact: true }).getByRole('listitem');

for (const javaScriptEnabled of [true, false]) {
	test(`fills, filters and deletes a collection, JavaScript ${javaScriptEnabled ? 'on' : 'off'}`, async ({
		browser,
		baseURL
	}) => {
		const context = await browser.newContext({ baseURL, locale: 'de-DE', javaScriptEnabled });
		const page = await context.newPage();
		await page.goto('/login');
		await login(page);
		await expect(page).toHaveURL('/folders');
		const name = `Geschenke ${word}`;

		// A whole folder into a new collection
		await page.goto(`/folders/${encodeURIComponent(folder)}`);
		await page.getByRole('checkbox', { name: 'Teile auswählen' }).check();
		await page.getByRole('button', { name: 'Auswahl sammeln' }).click();
		await expect(page.getByText('2 Modelle sind ausgewählt.')).toBeVisible();
		await page.getByLabel('Neue Sammlung').fill(name);
		await page.getByRole('button', { name: 'Anlegen und hinzufügen' }).click();
		await expect(page.getByRole('heading', { name })).toBeVisible();
		await expect(cards(page, 'Sammlung')).toHaveCount(2);

		// A single model on its page
		await page.goto(`/search?q=${word}+vase`);
		await page.getByRole('link', { name: 'vase.stl' }).click();
		await page.getByText('Zu einer Sammlung hinzufügen').click();
		await page.getByRole('checkbox', { name }).check();
		await page.getByLabel('Neue Sammlung').fill(name.toUpperCase());
		await page.getByRole('button', { name: 'Anwenden' }).click();
		await expect(page.getByRole('alert')).toHaveText(
			'Du hast schon eine Sammlung mit diesem Namen.'
		);
		await expect(page.getByRole('checkbox', { name })).toBeChecked();
		await page.getByLabel('Neue Sammlung').fill('');
		await page.getByRole('button', { name: 'Anwenden' }).click();
		await page.getByRole('link', { name }).click();
		await expect(cards(page, 'Sammlung')).toHaveCount(3);

		await page.getByRole('link', { name: 'In dieser Sammlung suchen' }).click();
		await expect(cards(page, 'Modelle')).toHaveCount(3);
		await expect(page.getByLabel('Sammlung')).toHaveValue(/\d+/);
		await page.getByRole('searchbox', { name: 'Suchbegriff' }).fill('achse');
		await page.getByRole('button', { name: 'Suchen' }).click();
		await expect(cards(page, 'Modelle')).toHaveCount(1);

		await page.getByRole('link', { name: 'Sammlungen' }).click();
		await page.getByRole('link', { name }).click();
		await page.getByText('Einträge herausnehmen').click();
		await page.getByRole('checkbox', { name: 'rad.stl' }).check();
		await page.getByRole('button', { name: 'Auswahl aus der Sammlung nehmen' }).click();
		await expect(cards(page, 'Sammlung')).toHaveCount(2);

		await page.getByText('Bearbeiten').click();
		await page.getByLabel('Beschreibung').fill(`Für ${word}`);
		await page.getByRole('button', { name: 'Speichern' }).click();
		await expect(page.locator('p', { hasText: `Für ${word}` })).toBeVisible();

		await page.getByText('Sammlung löschen').first().click();
		await page.getByRole('checkbox', { name: /^Die Sammlung endgültig löschen/ }).check();
		await page.getByRole('button', { name: 'Sammlung löschen' }).click();
		await expect(page).toHaveURL('/collections');
		await expect(page.getByRole('link', { name })).toHaveCount(0);
		await page.goto(`/search?q=${word}`);
		await expect(cards(page, 'Modelle')).toHaveCount(3);
		await context.close();
	});
}

test('fits on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/collections');
	await page.getByLabel('Name').fill(`Sammlung-${word.repeat(8)}`);
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.getByText('Diese Sammlung ist noch leer.')).toBeVisible();
	const collection = page.url();
	for (const address of [collection, '/collections', '/search', '/folders']) {
		await page.goto(address);
		const width = await page.evaluate(() => document.documentElement.scrollWidth);
		expect(width, address).toBeLessThanOrEqual(360);
	}
	await page.goto(collection);
	await page.getByText('Sammlung löschen').first().click();
	await page.getByRole('checkbox').check();
	await page.getByRole('button', { name: 'Sammlung löschen' }).click();
	await expect(page).toHaveURL('/collections');
});
