import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { login, modelsDir, scan } from './helpers.ts';

let word: string;
let folder: string;
let dir: string;

test.beforeEach(async ({ page }) => {
	// Appears in every name, as the tests share one library
	word = randomUUID().slice(0, 8);
	folder = `Test ${word}`;
	dir = join(modelsDir, folder);
	await mkdir(join(dir, 'Küche'), { recursive: true });
	await writeFile(join(dir, `${word}-kabelhalter.stl`), `${word} 1`);
	await writeFile(join(dir, `Küche/${word}-haken.3mf`), `${word} 2`);
	await page.goto('/login');
	await login(page);
	await expect(page).toHaveURL('/folders');
	await scan(page);
});

test.afterEach(() => rm(dir, { recursive: true, force: true }));

const cards = (page: Page) => page.getByRole('list', { name: 'Modelle' }).getByRole('listitem');

async function edit(page: Page, values: Record<string, string>) {
	await page.getByText('Bearbeiten').click();
	for (const [label, value] of Object.entries(values)) {
		await page.getByLabel(label).fill(value);
	}
	await page.getByRole('button', { name: 'Speichern' }).click();
}

async function search(page: Page, text: string) {
	const field = page.getByRole('searchbox', { name: 'Suchbegriff' });
	await field.fill(text);
	await field.press('Enter');
	await expect(page.getByRole('heading', { name: `Suchen: ${text}` })).toBeVisible();
}

test('edits metadata and finds the model by it', ({ page }) => editAndFind(page));

test('does the same without JavaScript', async ({ browser, baseURL }) => {
	const context = await browser.newContext({ javaScriptEnabled: false, locale: 'de-DE', baseURL });
	const page = await context.newPage();
	await page.goto('/login');
	await login(page);
	await editAndFind(page);
	await context.close();
});

async function editAndFind(page: Page) {
	await search(page, `${word} halter`);
	await expect(cards(page)).toHaveCount(1);
	await page.getByRole('link', { name: `${word}-kabelhalter.stl` }).click();
	await edit(page, {
		Titel: `Ordnung ${word}`,
		Tags: `Büro ${word}, PETG ${word}`,
		Quelle: 'printables.com/model/1',
		Lizenz: 'CC BY 4.0'
	});
	await expect(page.getByRole('heading', { name: `Ordnung ${word}` })).toBeVisible();
	await page.getByText('Notizen hinzufügen').click();
	await page.getByLabel('Notizen').getByRole('textbox').fill('0,2 mm\nohne Stützen <b>');
	await page.getByLabel('Notizen').getByRole('button', { name: 'Speichern' }).click();
	await expect(page.locator('p', { hasText: 'ohne Stützen <b>' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'printables.com' })).toHaveAttribute(
		'href',
		'https://printables.com/model/1'
	);

	await page.getByRole('link', { name: `PETG ${word}` }).click();
	await expect(cards(page)).toHaveCount(1);
	await expect(page.getByRole('checkbox', { name: `PETG ${word}` })).toBeChecked();
}

test('narrows results down by folder, format and tag', async ({ page }) => {
	await page.goto(`/folders/${encodeURIComponent(folder)}`);
	await search(page, word);
	await expect(cards(page)).toHaveCount(2);
	await expect(page.getByRole('list', { name: 'Ordner' }).getByRole('link')).toHaveText(
		new RegExp(folder)
	);

	await page.getByLabel('Format').selectOption('3MF');
	await expect(cards(page)).toHaveCount(1);
	await page.getByLabel('Format').selectOption('Alle Formate');
	await expect(cards(page)).toHaveCount(2);

	// Started in this folder, so it is offered
	await page.getByLabel('Suchen in').selectOption(folder);
	await expect(page).toHaveURL(/in=Test/);
	await page.getByRole('searchbox', { name: 'Suchbegriff' }).fill('haken');
	await page.getByRole('main').getByRole('button', { name: 'Suchen' }).click();
	await expect(cards(page)).toHaveCount(1);
	await page.reload();
	await expect(cards(page)).toHaveCount(1);
	await expect(page.getByLabel('Sortieren nach')).toHaveValue('');

	await cards(page).getByRole('link', { name: 'Küche' }).click();
	await expect(page.getByRole('heading', { name: 'Küche' })).toBeVisible();
	await page.getByRole('link', { name: 'Als Galerie mit Unterordnern' }).click();
	await expect(cards(page)).toHaveCount(1);
	await page.getByRole('link', { name: 'Filter zurücksetzen' }).click();
	// The heading was the same before
	await expect(page.getByRole('link', { name: 'Filter zurücksetzen' })).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Alle Modelle' })).toBeVisible();

	await search(page, `${word} gibtsnicht`);
	await expect(page.getByText('Nichts Passendes gefunden.')).toBeVisible();
});

test('keeps what was entered when it cannot be saved, and suggests tags', async ({ page }) => {
	await search(page, `${word} haken`);
	await page.getByRole('link', { name: `${word}-haken.3mf` }).click();
	await edit(page, { Titel: 'Haken', Tags: `Küche ${word}`, Quelle: 'javascript:alert(1)' });
	await expect(page.getByRole('alert')).toHaveText('Die Quelle muss eine Webadresse sein.');
	await expect(page.getByLabel('Titel')).toHaveValue('Haken');
	await page.getByLabel('Quelle').fill('');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('heading', { name: 'Haken' })).toBeVisible();
	await expect(page.getByLabel('Titel')).toBeHidden();

	await search(page, `${word} kabel`);
	await page.getByRole('link', { name: `${word}-kabelhalter.stl` }).click();
	await page.getByText('Bearbeiten').click();
	await page.getByLabel('Tags').fill(`Neu ${word}`);
	await page.getByRole('button', { name: `+ Küche ${word}` }).click();
	await expect(page.getByLabel('Tags')).toHaveValue(`Neu ${word}, Küche ${word}`);
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('list', { name: 'Tags' }).getByRole('listitem')).toHaveCount(2);

	// Metadata belongs to the model, not to the place
	await rename(join(dir, `${word}-kabelhalter.stl`), join(dir, `Küche/${word}-neu.stl`));
	await page.goto('/folders');
	await scan(page);
	await search(page, `kuche neu ${word}`);
	await expect(cards(page)).toContainText(`Küche ${word}`);
});
