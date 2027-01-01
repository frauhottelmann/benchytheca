import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { login, modelsDir, scan } from './helpers.ts';

let folder: string;
let dir: string;

test.beforeEach(async ({ page }) => {
	folder = `Test ${randomUUID()}`;
	dir = join(modelsDir, folder);
	const long = 'ein_ziemlich_langer_Name_ohne_Leerzeichen_wie_aus_dem_Netz_geladen_v2_final.stl';
	await mkdir(join(dir, 'Unterordner'), { recursive: true });
	await writeFile(join(dir, 'weg.stl'), `${folder} 1`);
	await writeFile(join(dir, 'bleibt.stl'), `${folder} 2`);
	await writeFile(join(dir, 'Unterordner', long), `${folder} 2`);
	await writeFile(join(dir, long), `${folder} 3`);
	await page.goto('/login');
	await login(page);
	await expect(page).toHaveURL('/folders');
	await scan(page);
});

test.afterEach(() => rm(dir, { recursive: true, force: true }));

const entry = (page: Page, text: string) => page.getByRole('listitem').filter({ hasText: text });

test('lists missing files and removes only the selected ones', async ({ page }) => {
	await rm(join(dir, 'weg.stl'));
	await rm(join(dir, 'Unterordner'), { recursive: true });
	await scan(page);
	await page.getByRole('link', { name: /Datei(en)? fehl/ }).click();
	await expect(page.getByRole('heading', { name: 'Fehlende Dateien' })).toBeVisible();
	await expect(entry(page, `${folder}/Unterordner`)).toContainText(`${folder}/bleibt.stl`);

	await entry(page, `${folder}/weg.stl`).getByRole('checkbox', { name: 'weg.stl' }).check();
	await page.getByRole('button', { name: 'Auswahl entfernen' }).click();
	await expect(entry(page, `${folder}/weg.stl`)).toHaveCount(0);
	await expect(entry(page, `${folder}/Unterordner`)).toHaveCount(1);

	await page.goto(`/folders/${encodeURIComponent(folder)}`);
	await expect(page.getByRole('link', { name: 'bleibt.stl', exact: true })).toBeVisible();
	await expect(page.getByText('weg.stl')).toHaveCount(0);
});

test('lists duplicates', async ({ page }) => {
	await page.getByRole('link', { name: /mehrfach vorhanden/ }).click();
	const group = entry(page, `${folder}/bleibt.stl`);
	await expect(group).toContainText(`${folder}/Unterordner`);
	await group.getByRole('link', { name: `${folder}/bleibt.stl` }).click();
	await expect(page.getByRole('heading', { name: 'bleibt.stl' })).toBeVisible();
});

test('fits on a phone', async ({ page }) => {
	await rm(join(dir, 'weg.stl'));
	await scan(page);
	await page.setViewportSize({ width: 360, height: 740 });
	const inFolder = `/folders/${encodeURIComponent(folder)}`;
	const pages = ['/folders', inFolder, `/search?in=${encodeURIComponent(folder)}`];
	for (const path of [...pages, '/missing', '/duplicates']) {
		await page.goto(path);
		const width = await page.evaluate(() => document.documentElement.scrollWidth);
		expect(width, path).toBeLessThanOrEqual(360);
	}

	await page.goto(inFolder);
	const row = page.getByRole('row', { name: 'bleibt.stl' }).first();
	await expect(row).toContainText(/STL, \d+.Byte/);
	const download = page.waitForEvent('download');
	await row.getByRole('link', { name: 'Herunterladen' }).click();
	expect((await download).suggestedFilename()).toBe('bleibt.stl');
	await row.getByRole('link', { name: 'bleibt.stl', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'bleibt.stl' })).toBeVisible();
	await page.getByText('Bearbeiten').click();
	const width = await page.evaluate(() => document.documentElement.scrollWidth);
	expect(width).toBeLessThanOrEqual(360);
});
