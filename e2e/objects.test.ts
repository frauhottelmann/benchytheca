import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { login, modelsDir, scan } from './helpers.ts';

let word: string;
let folder: string;

test.beforeEach(async ({ page }) => {
	word = randomUUID().slice(0, 8);
	folder = `Test ${word}`;
	await mkdir(join(modelsDir, folder, 'Teile'), { recursive: true });
	for (const name of ['rahmen.stl', 'rahmen.step', 'Teile/achse.stl']) {
		await writeFile(join(modelsDir, folder, name), `${word} ${name}`);
	}
	await page.goto('/login');
	await login(page);
	await expect(page).toHaveURL('/folders');
	await scan(page);
});

test.afterEach(() => rm(join(modelsDir, folder), { recursive: true, force: true }));

const cards = (page: Page, list = 'Modelle') =>
	page.getByRole('list', { name: list, exact: true }).getByRole('listitem');

/** From all models of the folder */
async function create(page: Page, title: string) {
	await page.goto(`/folders/${encodeURIComponent(folder)}`);
	await page.getByRole('link', { name: 'Verwalten' }).click();
	await expect(page.getByText('3 Modelle sind ausgewählt.')).toBeVisible();
	const field = page.getByLabel('Titel des neuen Objekts');
	await expect(field).toHaveValue(folder);
	await field.fill(title);
	await page.getByRole('button', { name: 'Objekt anlegen' }).click();
	await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

for (const javaScriptEnabled of [true, false]) {
	test(`groups files and finds the object, JavaScript ${javaScriptEnabled ? 'on' : 'off'}`, async ({
		browser,
		baseURL
	}) => {
		const context = await browser.newContext({ baseURL, locale: 'de-DE', javaScriptEnabled });
		const page = await context.newPage();
		await page.goto('/login');
		await login(page);
		await expect(page).toHaveURL('/folders');
		const title = `Drucker ${word}`;
		await create(page, title);
		await expect(cards(page, 'Dateien')).toHaveCount(3);

		await page.getByText('Bearbeiten').click();
		await page.getByRole('textbox', { name: 'Tags' }).fill(`Tag-${word}`);
		await page.getByRole('button', { name: 'Speichern' }).last().click();
		await expect(page.getByRole('link', { name: `Tag-${word}` })).toBeVisible();
		await page.getByText('Notizen hinzufügen').click();
		await page.getByRole('textbox', { name: 'Notizen' }).fill(`Notiz-${word}`);
		await page.getByRole('button', { name: 'Speichern' }).first().click();
		await expect(page.getByText(`Notiz-${word}`).first()).toBeVisible();

		// By its own details and by a file
		for (const text of [title, `Notiz-${word}`, `Tag-${word} achse`]) {
			await page.goto(`/search?q=${encodeURIComponent(text)}`);
			await expect(cards(page)).toHaveCount(1);
			await expect(cards(page)).toContainText('Objekt: 3 Dateien');
		}
		// The folder still shows the files
		await page.goto(`/folders/${encodeURIComponent(folder)}`);
		await expect(page.locator('tbody .name')).toHaveText([/Gehört zu:/, /Gehört zu:/]);
		await page.getByRole('link', { name: title }).first().click();

		await page.getByText('Dateien und Titelbild').click();
		await page.getByRole('checkbox', { name: 'achse.stl' }).check();
		await page.getByRole('button', { name: 'Auswahl aus dem Objekt nehmen' }).click();
		await expect(cards(page, 'Dateien')).toHaveCount(2);

		// And back again
		await page.goto(`/folders/${encodeURIComponent(folder)}/Teile`);
		await page.getByRole('checkbox', { name: 'achse.stl auswählen' }).check();
		await page.getByRole('button', { name: 'Auswahl verwalten' }).click();
		await page.getByLabel('Vorhandenes Objekt').selectOption(title);
		await page.getByRole('button', { name: 'Zu diesem Objekt hinzufügen' }).click();
		await expect(cards(page, 'Dateien')).toHaveCount(3);

		await page.getByText('Dateien und Titelbild').click();
		await page.getByRole('checkbox', { name: /^Titel, Tags und die Notizen/ }).check();
		await page.getByRole('button', { name: 'Objekt auflösen' }).click();
		await expect(page).toHaveURL('/search');
		await page.goto(`/search?q=${word}`);
		await expect(cards(page)).toHaveCount(3);
		expect(await readFile(join(modelsDir, folder, 'Teile/achse.stl'), 'utf8')).toContain(word);
		await context.close();
	});
}

test('downloads an object and fits on a phone', async ({ page }) => {
	await create(page, `Drucker/${word}`);
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('link', { name: 'Als ZIP herunterladen' }).click()
	]);
	expect(download.suggestedFilename()).toBe(`Drucker_${word}.zip`);
	// Names are stored as plain text and files without compression
	const zip = await readFile(await download.path(), 'latin1');
	for (const name of ['rahmen.stl', 'rahmen.step', 'Teile/achse.stl']) {
		expect(zip).toContain(`Drucker_${word}/${name}`);
		expect(zip).toContain(`${word} ${name}`);
	}
	await page.setViewportSize({ width: 360, height: 740 });
	await page.getByText('Dateien und Titelbild').click();
	const object = page.url();
	for (const address of [object, `/folders/${encodeURIComponent(folder)}`]) {
		if (address !== object) await page.goto(address);
		const width = await page.evaluate(() => document.documentElement.scrollWidth);
		expect(width, address).toBeLessThanOrEqual(360);
	}
});
