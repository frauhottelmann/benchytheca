import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { join } from 'node:path';
import { expect, test, type Page, type Route } from '@playwright/test';
import { login, modelsDir } from './helpers.ts';

let folder: string;
let dir: string;

test.beforeEach(async ({ page }) => {
	folder = `Test ${randomUUID()}`;
	dir = join(modelsDir, folder);
	await page.goto('/login');
	await login(page);
	await expect(page).toHaveURL('/folders');
	await createFolder(page, folder);
});

test.afterEach(() => rm(dir, { recursive: true, force: true }));

async function createFolder(page: Page, name: string) {
	await page.getByText('Neuer Ordner').click();
	await page.getByRole('textbox', { name: 'Name' }).fill(name);
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

const file = (name: string, content: string) => ({
	name,
	mimeType: 'application/octet-stream',
	buffer: Buffer.from(content)
});
const pick = (page: Page, ...files: ReturnType<typeof file>[]) =>
	page.locator('input[type=file]').setInputFiles(files);
const uploads = (page: Page) => page.getByRole('region', { name: 'Uploads' }).getByRole('listitem');
const names = (page: Page) => page.locator('tbody .name');

test('creates nested folders and suggests a free name', async ({ page }) => {
	await createFolder(page, 'Größe 100% #1?');
	expect(await readdir(dir)).toEqual(['Größe 100% #1?']);
	await expect(page.getByRole('textbox', { name: 'Name' })).toBeHidden();

	await page
		.getByRole('navigation', { name: 'Breadcrumb' })
		.getByRole('link', { name: folder })
		.click();
	await expect(page.getByRole('heading', { name: folder })).toBeVisible();
	await page.getByText('Neuer Ordner').click();
	const name = page.getByRole('textbox', { name: 'Name' });
	await name.fill('Größe 100% #1?');
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.getByRole('alert')).toContainText('Diesen Namen gibt es hier schon');
	await expect(name).toHaveValue('Größe 100% #1? (2)');
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.getByRole('heading', { name: 'Größe 100% #1? (2)' })).toBeVisible();
});

test('uploads several files and shows them right away', async ({ page }) => {
	// Larger than what the server accepts for ordinary forms
	const large = `${folder} `.repeat(50_000);
	await pick(
		page,
		file('Größe 100% #1?.stl', large),
		file('b.STEP', `${folder} b`),
		file('notiz.txt', 'x')
	);
	await expect(uploads(page)).toContainText(['Gespeichert', 'Gespeichert', 'Nur STL-']);
	await expect(names(page)).toHaveText(['b.STEP', 'Größe 100% #1?.stl'], { useInnerText: true });
	expect(await readFile(join(dir, 'Größe 100% #1?.stl'), 'utf8')).toBe(large);
	expect((await readdir(dir)).sort()).toEqual(['Größe 100% #1?.stl', 'b.STEP']);
});

test('uploads files that are dropped on the page', async ({ page }) => {
	const data = await page.evaluateHandle((content) => {
		const transfer = new DataTransfer();
		transfer.items.add(new File([content], 'gezogen.3mf'));
		return transfer;
	}, folder);
	await page.getByRole('main').dispatchEvent('drop', { dataTransfer: data });
	await expect(names(page)).toHaveText(['gezogen.3mf'], { useInnerText: true });
	expect(await readFile(join(dir, 'gezogen.3mf'), 'utf8')).toBe(folder);
});

test('does not overwrite and offers another name', async ({ page }) => {
	await writeFile(join(dir, 'teil.stl'), 'alt');
	await pick(page, file('teil.stl', `${folder} neu`));
	await expect(uploads(page)).toContainText('Es wurde nichts überschrieben');
	await expect(page.getByLabel('Neuer Name')).toHaveValue('teil (2).stl');
	await page.getByRole('button', { name: 'Unter diesem Namen speichern' }).click();
	await expect(uploads(page)).toContainText('Gespeichert');
	expect(await readFile(join(dir, 'teil.stl'), 'utf8')).toBe('alt');
	expect(await readFile(join(dir, 'teil (2).stl'), 'utf8')).toBe(`${folder} neu`);
});

test('points to a file with the same content', async ({ page }) => {
	await pick(page, file('teil.stl', folder));
	await expect(uploads(page)).toContainText('Gespeichert');
	await pick(page, file('kopie.stl', folder));
	await expect(uploads(page).nth(1)).toContainText('schon vorhanden');
	await expect(uploads(page).getByRole('link', { name: `${folder}/teil.stl` })).toBeVisible();
	expect(await readdir(dir)).toEqual(['teil.stl']);

	await page.getByRole('button', { name: 'Trotzdem speichern' }).click();
	await expect(names(page)).toHaveText([/^\s*kopie\.stl/, /^\s*teil\.stl/]);
});

test('cancels uploads', async ({ page }) => {
	const held: Route[] = [];
	await page.route('**/upload/**', (route) => {
		if (route.request().method() !== 'PUT') return route.continue();
		held.push(route);
	});
	await pick(page, file('teil.stl', folder), file('zweites.stl', `${folder} 2`));
	await expect.poll(() => held.length).toBe(1);
	await page.getByRole('button', { name: 'Abbrechen: zweites.stl' }).click();
	await page.getByRole('button', { name: 'Abbrechen: teil.stl' }).click();
	await expect(uploads(page)).toHaveCount(0);
	expect(await readdir(dir)).toEqual([]);

	// Nothing is sent once it has been cancelled
	await held[0].abort().catch(() => {});
	expect(held).toHaveLength(1);
	await page.unroute('**/upload/**');
	await pick(page, file('teil.stl', folder));
	await expect(uploads(page)).toContainText('Gespeichert');
});

test('leaves nothing behind when the connection breaks off', async ({ page, baseURL }) => {
	const [cookie] = (await page.context().cookies()).filter(({ httpOnly }) => httpOnly);
	const request = baseURL!.startsWith('https:') ? httpsRequest : httpRequest;
	const upload = request(`${baseURL}/upload/${encodeURIComponent(folder)}/teil.stl?size=1000`, {
		method: 'PUT',
		rejectUnauthorized: false,
		headers: {
			'Content-Type': 'application/octet-stream',
			'Content-Length': 1000,
			Cookie: `${cookie.name}=${cookie.value}`
		}
	});
	upload.on('error', () => {});
	upload.write('x'.repeat(500));
	await expect.poll(() => readdir(dir)).toEqual([expect.stringMatching(/^\.benchytheca-upload-/)]);
	upload.destroy();
	await expect.poll(() => readdir(dir)).toEqual([]);
});

test('refuses uploads outside the model folder and without a session', async ({
	page,
	playwright,
	baseURL
}) => {
	const target = `/upload/${encodeURIComponent(folder)}`;
	const headers = { 'Content-Type': 'application/octet-stream' };
	for (const path of ['..%2Fx.stl', '..%2F..%2F..%2Fx.stl', '%2Fetc%2Fx.stl', '.x%2Fx.stl']) {
		const response = await page.request.put(`${target}%2F${path}?size=1`, { data: 'x', headers });
		expect(response.status()).toBe(404);
	}
	expect(existsSync(join(modelsDir, 'x.stl'))).toBe(false);

	const anonymous = await playwright.request.newContext({ baseURL });
	const response = await anonymous.put(`${target}/x.stl?size=1`, {
		data: 'x',
		headers,
		maxRedirects: 0
	});
	expect(response.status()).toBe(303);
	const origin = { Origin: new URL(baseURL!).origin };
	const form = { password: 'x'.repeat(1_100_000) };
	const login = await anonymous.post('/login', { form, headers: origin, maxRedirects: 0 });
	expect(login.status()).toBe(413);
	await anonymous.dispose();
	expect(await readdir(dir)).toEqual([]);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('creates folders and explains uploads', async ({ page }) => {
		await expect(page.locator('noscript')).toBeVisible();
		await page.getByText('Neuer Ordner').click();
		await page.getByRole('textbox', { name: 'Name' }).fill('.versteckt');
		await page.getByRole('button', { name: 'Anlegen' }).click();
		await expect(page.getByRole('alert')).toContainText('nicht möglich');
	});
});
