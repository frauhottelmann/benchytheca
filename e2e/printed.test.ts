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
	await mkdir(join(modelsDir, folder), { recursive: true });
	for (const name of ['vase.stl', 'rad.stl']) {
		await writeFile(join(modelsDir, folder, name), `${word} ${name}`);
	}
	await page.goto('/login');
	await login(page);
	await expect(page).toHaveURL('/folders');
	await scan(page);
});

test.afterEach(() => rm(join(modelsDir, folder), { recursive: true, force: true }));

const cards = (page: Page) =>
	page.getByRole('list', { name: 'Modelle', exact: true }).getByRole('listitem');

async function openVase(page: Page) {
	await page.goto(`/search?q=${word}+vase`);
	await page.getByRole('link', { name: 'vase.stl' }).click();
	await expect(page.getByRole('heading', { name: 'vase.stl' })).toBeVisible();
}

test('marks a model with one click, then filters and groups it', async ({ browser, baseURL }) => {
	// On the other side of the date line, it is mostly another day than on the server
	const context = await browser.newContext({
		baseURL,
		locale: 'de-DE',
		timezoneId: 'Pacific/Kiritimati'
	});
	const page = await context.newPage();
	await page.goto('/login');
	await login(page);
	await expect(page).toHaveURL('/folders');
	await openVase(page);
	const printed = page.getByRole('checkbox', { name: 'Gedruckt' });
	const date = page.getByLabel('Datum', { exact: true });
	await expect(date).toBeHidden();
	const saved = () => page.waitForResponse((response) => response.url().endsWith('?/savePrinted'));
	await page.waitForLoadState('networkidle');
	await Promise.all([saved(), printed.click()]);
	await page.reload();
	await expect(printed).toBeChecked();
	const today = new Date().toLocaleDateString('sv', { timeZone: 'Pacific/Kiritimati' });
	await expect(date).toHaveValue(today);

	await page.goto(`/search?q=${word}`);
	await expect(cards(page).filter({ hasText: 'vase.stl' })).toContainText('Gedruckt');
	await expect(cards(page).filter({ hasText: 'rad.stl' })).not.toContainText('Gedruckt');
	await page.getByLabel('Gedruckt').selectOption('Noch nicht gedruckt');
	await expect(cards(page)).toHaveCount(1);
	await expect(cards(page)).toContainText('rad.stl');

	await page.goto(`/folders/${encodeURIComponent(folder)}`);
	await page.getByRole('link', { name: 'Verwalten' }).click();
	await page.getByRole('button', { name: 'Objekt anlegen' }).click();
	await expect(page.getByText('1 von 2 gedruckt')).toBeVisible();
	await page.goto(`/search?q=${word}`);
	await expect(cards(page)).toContainText('1 von 2 gedruckt');

	await openVaseFromObject(page);
	await page.waitForLoadState('networkidle');
	await Promise.all([saved(), printed.click()]);
	await page.reload();
	await expect(printed).not.toBeChecked();
	await context.close();
});

async function openVaseFromObject(page: Page) {
	await cards(page).getByRole('link', { name: folder }).click();
	await page.getByRole('link', { name: 'vase.stl' }).click();
	await expect(page.getByRole('heading', { name: 'vase.stl' })).toBeVisible();
}

test('works without JavaScript', async ({ browser, baseURL }) => {
	const context = await browser.newContext({ baseURL, locale: 'de-DE', javaScriptEnabled: false });
	const page = await context.newPage();
	await page.goto('/login');
	await login(page);
	await openVase(page);
	const printed = page.getByRole('checkbox', { name: 'Gedruckt' });
	const date = page.getByLabel('Datum', { exact: true });
	const save = page.getByRole('button', { name: 'Datum übernehmen' });
	await printed.check();
	await expect(date).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
	await date.fill('2026-03-14');
	await save.click();
	await expect(printed).toBeChecked();
	await expect(date).toHaveValue('2026-03-14');
	await date.fill('');
	await save.click();
	await expect(printed).toBeChecked();
	await expect(date).toHaveValue('');
	await printed.uncheck();
	await save.click();
	await expect(printed).not.toBeChecked();
	await context.close();
});

test('fits on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await openVase(page);
	await page.getByRole('checkbox', { name: 'Gedruckt' }).click();
	await expect(page.getByLabel('Datum', { exact: true })).toBeVisible();
	const width = await page.evaluate(() => document.documentElement.scrollWidth);
	expect(width).toBeLessThanOrEqual(360);
});
