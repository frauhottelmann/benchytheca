import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { devices, expect, test, type Page } from '@playwright/test';
import { login, modelsDir, scan } from './helpers.ts';

const content = `solid ${randomUUID()}\nendsolid\n`;
let folder: string;

test.beforeEach(async ({ page }) => {
	folder = `Test ${randomUUID()}`;
	await mkdir(join(modelsDir, folder));
	await writeFile(join(modelsDir, folder, 'Größe 100%.stl'), content);
	await page.goto('/login');
	await login(page);
	await expect(page).toHaveURL('/folders');
	await scan(page);
});

test.afterEach(() => rm(join(modelsDir, folder), { recursive: true, force: true }));

async function openModel(page: Page) {
	await page.goto(`/folders/${encodeURIComponent(folder)}`);
	await page.getByRole('link', { name: 'Größe 100%.stl', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Größe 100%.stl' })).toBeVisible();
}

/** Takes the link apart in the same way as OrcaSlicer */
async function addressIn(page: Page): Promise<string> {
	const link = page.getByRole('link', { name: 'OrcaSlicer öffnen', exact: true });
	const href = (await link.getAttribute('href'))!;
	expect(href).toMatch(/^orcaslicer:\/\/open\?file=/);
	return decodeURIComponent(href.slice('orcaslicer://open?file='.length));
}

for (const javaScriptEnabled of [true, false]) {
	test(`lets OrcaSlicer download the file, JavaScript ${javaScriptEnabled ? 'on' : 'off'}`, async ({
		browser,
		playwright,
		baseURL
	}) => {
		const context = await browser.newContext({ baseURL, locale: 'de-DE', javaScriptEnabled });
		const page = await context.newPage();
		await page.goto('/login');
		await login(page);
		await expect(page).toHaveURL('/folders');
		await openModel(page);
		await page.getByRole('button', { name: 'In OrcaSlicer öffnen' }).click();
		const address = await addressIn(page);
		expect(address.startsWith(`${new URL(baseURL!).origin}/slicer/`)).toBe(true);
		expect(address).toMatch(/\/Grosse_100\.stl$/);
		await context.close();

		// Not signed in, like the slicer
		const slicer = await playwright.request.newContext();
		const response = await slicer.get(address, { headers: { range: 'bytes=0-' } });
		expect(response.status()).toBe(200);
		expect(await response.text()).toBe(content);
		expect(response.headers()['content-disposition']).toContain('filename="Gr__e 100_.stl"');

		// Goes on with a paused download
		const rest = await slicer.get(address, { headers: { range: 'bytes=10-' } });
		expect(rest.status()).toBe(206);
		expect(rest.headers()['content-range']).toBe(
			`bytes 10-${content.length - 1}/${content.length}`
		);
		expect(await rest.text()).toBe(content.slice(10));
		const beyond = await slicer.get(address, { headers: { range: 'bytes=9999-' } });
		expect(beyond.status()).toBe(416);

		// The key does not open anything else
		const key = new URL(address).pathname.split('/')[2];
		const wrong = address.replace(key, `${key.slice(0, -2)}xx`);
		const refused = await slicer.get(wrong);
		expect(refused.status()).toBe(404);
		expect(await refused.text()).toBe(
			'This link has expired. Open the model from Benchytheca again.'
		);
		const inside = await slicer.get(new URL('/folders', address).href, { maxRedirects: 0 });
		expect(inside.status()).toBe(303);
		await slicer.dispose();
	});
}

test('offers only the download on a phone', async ({ browser, baseURL, browserName }) => {
	test.skip(browserName === 'firefox', 'Playwright cannot emulate phones in Firefox');
	const context = await browser.newContext({ ...devices['iPhone 15'], baseURL, locale: 'de-DE' });
	const page = await context.newPage();
	await page.goto('/login');
	await login(page);
	await expect(page).toHaveURL('/folders');
	await openModel(page);
	await expect(page.getByRole('link', { name: 'Herunterladen' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'In OrcaSlicer öffnen' })).toBeHidden();
	await context.close();
});
