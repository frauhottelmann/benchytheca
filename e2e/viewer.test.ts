import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { OcctKernel } from 'occt-wasm';
import {
	binaryStl,
	boxMesh,
	boxTriangles,
	modelXml,
	textStl,
	threeMf,
	tinyPng
} from '../src/lib/testing/files.ts';
import { login, modelsDir, scan } from './helpers.ts';

let folder: string;
let dir: string;

test.beforeEach(async ({ page }, { project }) => {
	// Explains failures that only happen in CI
	page.on('console', (message) => {
		if (message.type() === 'warning') console.log(`[${project.name}] ${message.text()}`);
	});
	folder = `Test ${randomUUID()}`;
	dir = join(modelsDir, folder);
	await mkdir(dir, { recursive: true });
	await page.goto('/login');
	await login(page);
	await expect(page).toHaveURL('/folders');
});

test.afterEach(() => rm(dir, { recursive: true, force: true }));

/** Files with the same content share their preview, so the unique folder name goes into each. */
const box = (x: number, y: number, z: number) => binaryStl(boxTriangles([x, y, z]), folder);

async function openFolder(page: Page) {
	await scan(page);
	await page.goto(`/folders/${encodeURIComponent(folder)}`);
}

async function openModel(page: Page, name: string) {
	await page.getByRole('link', { name, exact: true }).click();
	await expect(page.getByRole('heading', { name })).toBeVisible();
}

const viewer = (page: Page) => page.getByRole('application', { name: '3D-Ansicht' });

/** Share of the pixels that are not transparent */
const coverage = (page: Page, selector: string) =>
	page.locator(selector).evaluate(async (image: HTMLImageElement) => {
		await image.decode();
		const canvas = document.createElement('canvas');
		canvas.width = image.naturalWidth;
		canvas.height = image.naturalHeight;
		const context = canvas.getContext('2d')!;
		context.drawImage(image, 0, 0);
		const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
		let visible = 0;
		for (let i = 3; i < data.length; i += 4) if (data[i] > 200) visible++;
		return { width: canvas.width, share: visible / (data.length / 4) };
	});

async function stepFile() {
	const kernel = await OcctKernel.init();
	const hole = kernel.translate(kernel.makeCylinder(5, 50), 20, 20, -5);
	const part = kernel.cut(kernel.makeBox(80, 40, 25.4), hole);
	// Written in inches, but always shown in millimetres
	return `${kernel.exportStep(part, { unit: 'inch' })}/* ${folder} */`;
}

const files: Record<string, () => Promise<string | Uint8Array> | string | Uint8Array> = {
	'binär.stl': () => binaryStl(boxTriangles([80, 40, 25.4], [500, 0, -10]), folder),
	'text.STL': () => `${textStl(boxTriangles([80, 40, 25.4]))}solid ${folder}\nendsolid`,
	'teile.3mf': () =>
		threeMf({
			'3D/3dmodel.model': modelXml(
				'<object id="2"><components><component p:path="/3D/a.model" objectid="1"/></components></object>',
				'<item objectid="2" transform="1 0 0 0 1 0 0 0 1 30 30 0"/>'
			),
			'Metadata/name.txt': folder,
			'3D/a.model': modelXml(`<object id="1">${boxMesh([80, 40, 25.4])}</object>`, '')
		}),
	'gehäuse.step': stepFile
};

for (const [name, content] of Object.entries(files)) {
	test(`shows ${name} with its dimensions and stores a preview`, async ({ page }) => {
		const problems: string[] = [];
		page.on('pageerror', (error) => problems.push(String(error)));
		await writeFile(join(dir, name), await content());
		await openFolder(page);
		await expect(page.locator('tbody img')).toHaveCount(0);
		await openModel(page, name);
		await expect(viewer(page)).toBeVisible({ timeout: 30_000 });
		await expect(page.getByText('80 × 40 × 25,4 mm')).toBeVisible();

		await page.goto(`/folders/${encodeURIComponent(folder)}`);
		const { width, share } = await coverage(page, 'tbody img');
		expect(width).toBe(384);
		expect(share).toBeGreaterThan(0.2);
		expect(share).toBeLessThan(0.9);
		expect(problems).toEqual([]);
	});
}

test('turns the model with mouse and keyboard and resets the view', async ({ page }) => {
	await writeFile(join(dir, 'a.stl'), box(80, 40, 20));
	await openFolder(page);
	await openModel(page, 'a.stl');
	await expect(viewer(page)).toBeVisible();
	const picture = () => viewer(page).screenshot();
	const first = await picture();

	const { x, y, width, height } = (await viewer(page).boundingBox())!;
	await page.mouse.move(x + width / 2, y + height / 2);
	await page.mouse.down();
	await page.mouse.move(x + width / 2 + 120, y + height / 2 + 40, { steps: 5 });
	await page.mouse.up();
	await expect.poll(async () => (await picture()).equals(first)).toBe(false);
	await page.getByRole('button', { name: 'Ansicht zurücksetzen' }).click();
	await page.mouse.move(0, 0);
	await page.getByRole('heading', { name: 'a.stl' }).click();
	await expect.poll(async () => (await picture()).equals(first)).toBe(true);

	await viewer(page).focus();
	await page.keyboard.press('ArrowLeft');
	await expect.poll(async () => (await picture()).equals(first)).toBe(false);
});

test('generates missing previews and reports files that cannot be shown', async ({ page }) => {
	for (const n of [1, 2, 3]) {
		await writeFile(join(dir, `${n}.stl`), box(n, 1, 1));
	}
	await writeFile(join(dir, 'kaputt.stl'), `kaputt ${folder}`);
	await writeFile(
		join(dir, 'eingebettet.3mf'),
		threeMf({ 'Metadata/bild.png': tinyPng, zufall: folder }, 'Metadata/bild.png')
	);
	await openFolder(page);
	// Taken out of the file by the server
	await expect(page.locator('tbody img')).toHaveCount(1);
	await page.getByRole('button', { name: 'Vorschaubilder erzeugen' }).click();
	await expect(page.locator('tbody img')).toHaveCount(4, { timeout: 30_000 });
	await expect(page.getByText(/ließ(en)? sich nicht anzeigen/)).toBeVisible({ timeout: 30_000 });

	await openModel(page, 'kaputt.stl');
	await expect(page.getByText('Diese Datei lässt sich nicht anzeigen.')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Herunterladen' })).toBeVisible();
});

test('protects previews and accepts only images', async ({ page, playwright, baseURL }) => {
	await writeFile(join(dir, 'a.stl'), box(1, 2, 3));
	await openFolder(page);
	const saved = page.waitForRequest((request) => request.method() === 'PUT');
	await openModel(page, 'a.stl');
	const path = new URL((await saved).url()).pathname;
	await expect(page.getByText('1 × 2 × 3 mm')).toBeVisible();

	const put = (target: string, data: Buffer) =>
		page.request.put(target, { data, headers: { 'Content-Type': 'image/png' } });
	const size = '?width=1&depth=1&height=1';
	expect((await put(`${path}${size}`, Buffer.from('<svg/>'))).status()).toBe(415);
	expect((await put(`${path}?width=1&depth=-1&height=1`, tinyPng)).status()).toBe(400);
	expect((await put(`/previews/..%2F..%2Fx${size}`, tinyPng)).status()).toBe(404);
	const image = await page.request.get(path);
	expect(image.headers()['content-type']).toBe('image/png');

	const anonymous = await playwright.request.newContext({ baseURL });
	for (const target of [path, '/previews/missing', '/models/1']) {
		expect((await anonymous.get(target, { maxRedirects: 0 })).status()).toBe(303);
	}
	const licenses = await anonymous.get('/licenses');
	expect(await licenses.text()).toContain('Open CASCADE exception');
	await anonymous.dispose();
});

test('asks before loading a large file', async ({ page }) => {
	test.slow();
	await writeFile(join(dir, 'gross.stl'), box(1, 2, 3));
	// Trailing bytes are allowed
	const file = await readFile(join(dir, 'gross.stl'));
	await writeFile(join(dir, 'gross.stl'), Buffer.concat([file, Buffer.alloc(100_000_001)]));
	await openFolder(page);
	await openModel(page, 'gross.stl');
	await expect(page.getByText('Diese Datei ist groß (100 MB).')).toBeVisible();
	await page.getByRole('button', { name: '3D-Ansicht laden' }).click();
	await expect(page.getByText('1 × 2 × 3 mm')).toBeVisible({ timeout: 30_000 });
});
