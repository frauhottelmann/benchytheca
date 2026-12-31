import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Download, type Page } from '@playwright/test';
import { login, modelsDir } from './helpers.ts';

let folder: string;

// The browsers run in parallel on one instance, so each test works in its own folder
test.beforeEach(async ({ page }) => {
	folder = `Test ${randomUUID()}`;
	await mkdir(join(modelsDir, folder, 'Größe 100% #1?/leer'), { recursive: true });
	await writeFile(join(modelsDir, folder, 'teil10.stl'), `${folder} zehn`);
	await writeFile(join(modelsDir, folder, 'teil2.stl'), `${folder} zwei`);
	await writeFile(join(modelsDir, folder, 'Größe 100% #1?', "Bö'x (1).3mf"), `${folder} box`);
	await page.goto('/login');
	await login(page);
	await expect(page).toHaveURL('/folders');
});

test.afterEach(() => rm(join(modelsDir, folder), { recursive: true }));

/** Waits until the page shows the result of a scan that started after this call */
async function scan(page: Page) {
	await expect(async () => {
		await page.getByRole('button', { name: 'Jetzt einlesen' }).click({ timeout: 1000 });
	}).toPass();
	await expect(page.getByText('Zuletzt eingelesen')).toBeVisible({ timeout: 20_000 });
}

/** WebKit on Linux saves spaces as underscores, although the header contains spaces */
function expectName(download: Download, name: string) {
	const spaces = (value: string) => value.replaceAll('_', ' ');
	expect(spaces(download.suggestedFilename())).toBe(spaces(name));
}

test('browses folders and downloads files', async ({ page }) => {
	await scan(page);
	await page
		.getByRole('navigation', { name: 'Ordner' })
		.getByRole('link', { name: folder })
		.click();
	await expect(page.getByRole('heading', { name: folder })).toBeVisible();
	await expect(page.locator('tbody .name')).toHaveText(['teil2.stl', 'teil10.stl']);

	await page.getByRole('main').getByRole('link', { name: 'Größe 100% #1?' }).click();
	await expect(page.getByRole('heading', { name: 'Größe 100% #1?' })).toBeVisible();
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Größe 100% #1?' })).toBeVisible();

	const fileDownload = page.waitForEvent('download');
	await page.getByRole('link', { name: "Herunterladen: Bö'x (1).3mf" }).click();
	const file = await fileDownload;
	expectName(file, "Bö'x (1).3mf");
	expect(await readFile(await file.path(), 'utf8')).toBe(`${folder} box`);

	await page.getByRole('main').getByRole('link', { name: 'leer' }).click();
	await expect(page.getByText('In diesem Ordner sind keine Modelle.')).toBeVisible();

	await page
		.getByRole('navigation', { name: 'Breadcrumb' })
		.getByRole('link', { name: folder })
		.click();
	const zipDownload = page.waitForEvent('download');
	await page.getByRole('link', { name: 'Ordner als ZIP herunterladen' }).click();
	const zip = await zipDownload;
	expectName(zip, `${folder}.zip`);
	const content = await readFile(await zip.path());
	for (const part of ['teil2.stl', "Größe 100% #1?/Bö'x (1).3mf", 'box']) {
		expect(content.includes(`${folder}${part === 'box' ? ' ' : '/'}${part}`)).toBe(true);
	}
});

test('shows copies and missing files after a scan', async ({ page }) => {
	await scan(page);
	await page.goto(`/folders/${encodeURIComponent(folder)}`);
	await expect(page.getByText('teil2.stl')).toBeVisible();

	await writeFile(join(modelsDir, folder, 'kopie.stl'), `${folder} zwei`);
	await rm(join(modelsDir, folder, 'teil10.stl'));
	await scan(page);
	await expect(page.getByRole('row', { name: 'teil10.stl' })).toContainText('Fehlt');
	await expect(page.getByRole('row', { name: /^kopie\.stl/ })).toContainText(`${folder}/teil2.stl`);

	await rename(join(modelsDir, folder, 'teil2.stl'), join(modelsDir, folder, 'umbenannt.stl'));
	await scan(page);
	await expect(page.locator('tbody .name')).toHaveText([/kopie/, /teil10/, /umbenannt/]);
});

test('answers unknown folders and files with a readable page', async ({ page }) => {
	const response = await page.goto('/folders/gibt/es/nicht');
	expect(response?.status()).toBe(404);
	await expect(page.getByRole('heading', { name: 'Diese Seite gibt es nicht.' })).toBeVisible();
	expect((await page.request.get('/models/999999999/file')).status()).toBe(404);
	expect((await page.request.get('/download/..%2F..%2Fetc')).status()).toBe(404);
});

test('keeps files behind the login', async ({ playwright, baseURL }) => {
	const anonymous = await playwright.request.newContext({ baseURL });
	for (const path of ['/folders', '/download', '/models/1/file']) {
		const response = await anonymous.get(path, { maxRedirects: 0 });
		expect(response.status()).toBe(303);
	}
	await anonymous.dispose();
});
