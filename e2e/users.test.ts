import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { atLeast, type Role } from '../src/lib/roles.ts';
import { ACCESS } from '../src/lib/server/access.ts';
import { stepAt, totpCode } from '../src/lib/server/totp.ts';
import { login, modelsDir, password, scan } from './helpers.ts';

const OWN_PASSWORD = 'mein eigenes passwort';

let word: string;
let name: string;

test.beforeEach(async ({ page }) => {
	word = randomUUID().slice(0, 8);
	name = `Test ${word}`;
	await page.goto('/login');
	await login(page);
	await expect(page).toHaveURL('/folders');
});

test.afterEach(async ({ page }) => {
	await page.goto('/users');
	const entry = userEntry(page);
	if (!(await entry.count())) return;
	await entry.getByText(`${name} verwalten`).click();
	await entry.getByRole('checkbox').check();
	await entry.getByRole('button', { name: 'Benutzer entfernen' }).click();
	await expect(entry).toHaveCount(0);
});

const userEntry = (page: Page) =>
	page.getByRole('list', { name: 'Benutzer' }).getByRole('listitem').filter({ hasText: name });

/** Returns the first password */
async function create(page: Page, role: string): Promise<string> {
	await page.goto('/account');
	await page.getByRole('link', { name: 'Benutzer verwalten' }).click();
	const form = page.locator('form', { hasText: 'Neuer Benutzer' });
	await form.getByLabel('Name').fill(name);
	await form.getByLabel('Rolle').selectOption(role);
	await form.getByRole('button', { name: 'Anlegen' }).click();
	return firstPassword(page);
}

async function firstPassword(page: Page): Promise<string> {
	await expect(page.getByText(`Erstes Passwort für ${name}:`)).toBeVisible();
	return (await page.locator('code').textContent())!;
}

/** Signs the new user in with a browser of their own */
async function firstSignIn(browser: Browser, baseURL: string, first: string, script = true) {
	const context = await browser.newContext({
		baseURL,
		locale: 'de-DE',
		javaScriptEnabled: script
	});
	const page = await context.newPage();
	await page.goto('/login');
	await login(page, first, name);
	await expect(page).toHaveURL('/account/password');
	// There is no way around it
	await page.goto('/folders');
	await expect(page).toHaveURL('/account/password');
	await page.getByLabel('Neues Passwort', { exact: false }).first().fill(OWN_PASSWORD);
	await page.getByLabel('Neues Passwort wiederholen').fill(OWN_PASSWORD);
	await page.getByRole('button', { name: 'Passwort ändern' }).click();
	await expect(page).toHaveURL('/folders');
	return page;
}

for (const role of ['viewer', 'editor'] satisfies Role[]) {
	test(`lets the role ${role} do only what it may`, async ({ page, browser, baseURL }) => {
		const own = await firstSignIn(browser, baseURL!, await create(page, role));
		const anonymous = await browser.newContext({ baseURL });
		const headers = { origin: baseURL!, accept: 'text/html' };
		for (const [key, needed] of Object.entries(ACCESS)) {
			const [method, route] = key.split(' ');
			const address = route.replace('[...path]', 'x').replace(/\[\w+\]/g, '999999999');
			const options = { method, headers, maxRedirects: 0, form: method === 'GET' ? undefined : {} };
			const allowed = needed === 'public' || atLeast(role, needed);
			if (!allowed) {
				const response = await own.request.fetch(address, options);
				expect(response.status(), key).toBe(403);
			} else if (method === 'GET') {
				const response = await own.request.fetch(address, options);
				expect(response.status(), key).not.toBe(403);
			}
			if (needed !== 'public') {
				const response = await anonymous.request.fetch(address, options);
				expect(response.status(), key).toBe(303);
				expect(response.headers().location, key).toBe('/login');
			}
		}
		await anonymous.close();
		await own.goto('/users');
		await expect(own.getByText('Dafür reicht deine Rolle nicht aus.')).toBeVisible();
		await own.context().close();
	});
}

test('shares models, but neither notes nor collections', async ({ page, browser, baseURL }) => {
	const dir = join(modelsDir, name);
	await mkdir(dir, { recursive: true });
	await writeFile(join(dir, `${word}.stl`), word);
	try {
		await scan(page);
		const own = await firstSignIn(browser, baseURL!, await create(page, 'viewer'));
		await expect(own.getByRole('button', { name: 'Jetzt einlesen' })).toHaveCount(0);
		await expect(own.getByText('Neuer Ordner')).toHaveCount(0);
		await own.goto(`/search?q=${word}`);
		await own.getByRole('link', { name: `${word}.stl` }).click();
		await expect(own.getByText('Bearbeiten')).toHaveCount(0);
		await own.getByText('Notizen hinzufügen').click();
		await own.getByRole('textbox', { name: 'Notizen' }).fill(`Geheim-${word}-Notiz`);
		await own.getByRole('button', { name: 'Speichern' }).click();
		await expect(own.getByText(`Geheim-${word}-Notiz`).first()).toBeVisible();

		for (const [who, found] of [
			[own, 1],
			[page, 0]
		] as const) {
			await who.goto(`/search?q=Geheim-${word}`);
			await expect(who.getByRole('link', { name: `${word}.stl` })).toHaveCount(found);
		}
		await page.goto(`/search?q=${word}`);
		await page.getByRole('link', { name: `${word}.stl` }).click();
		await expect(page.getByText('Notizen hinzufügen')).toBeVisible();

		await own.goto(`/folders/${encodeURIComponent(name)}`);
		await expect(own.getByRole('button', { name: 'Auswahl verwalten' })).toHaveCount(0);
		await own.getByRole('checkbox', { name: `${word}.stl auswählen` }).check();
		await own.getByRole('button', { name: 'Auswahl sammeln' }).click();
		await own.getByLabel('Neue Sammlung').fill(`Privat ${word}`);
		await own.getByRole('button', { name: 'Anlegen und hinzufügen' }).click();
		await expect(own.getByRole('heading', { name: `Privat ${word}` })).toBeVisible();
		const address = own.url();
		const headers = { origin: baseURL!, accept: 'text/html' };
		for (const action of ['', '?/save', '?/remove', '?/delete']) {
			const response = await page.request.fetch(address + action, {
				method: action ? 'POST' : 'GET',
				headers,
				form: action ? { name: 'Anders', confirmed: 'on' } : undefined
			});
			expect(response.status(), action).toBe(404);
		}
		await page.goto('/collections');
		await expect(page.getByText(`Privat ${word}`)).toHaveCount(0);
		await own.reload();
		await expect(own.getByRole('heading', { name: `Privat ${word}` })).toBeVisible();
		await own.context().close();
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

for (const script of [true, false]) {
	test(`asks for a second factor, JavaScript ${script ? 'on' : 'off'}`, async ({
		page,
		browser,
		baseURL
	}) => {
		const own = await firstSignIn(browser, baseURL!, await create(page, 'viewer'), script);
		await own.goto('/account/two-factor');
		await own.getByLabel('Jetziges Passwort').fill(OWN_PASSWORD);
		await own.getByRole('button', { name: 'Einrichten' }).click();
		await expect(own.getByRole('img', { name: 'QR-Code' })).toBeVisible();
		const secret = (await own.locator('code').textContent())!.replaceAll(' ', '');

		await own.getByLabel('Code', { exact: true }).fill('000');
		await own.getByRole('button', { name: 'Einschalten' }).click();
		await expect(own.getByRole('alert')).toContainText('Der Code stimmt nicht');
		const step = stepAt(Date.now());
		await own.getByLabel('Code', { exact: true }).fill(totpCode(secret, step));
		await own.getByRole('button', { name: 'Einschalten' }).click();
		const codes = own.getByRole('list', { name: 'Wiederherstellungscodes' });
		await expect(codes.getByRole('listitem')).toHaveCount(10);
		const recovery = (await codes.getByRole('listitem').first().textContent())!;

		// Each code works once, so the second sign-in takes the next one
		for (const code of [totpCode(secret, step + 1), recovery]) {
			await own.getByRole('button', { name: 'Abmelden' }).click();
			await expect(own).toHaveURL('/login');
			await login(own, OWN_PASSWORD, name);
			await expect(own).toHaveURL('/login/code');
			await own.getByLabel('Code').fill(code);
			await own.getByRole('button', { name: 'Anmelden' }).click();
			await expect(own).toHaveURL('/folders');
		}
		await own.goto('/account');
		await expect(own.getByText('9 Wiederherstellungscodes sind übrig.')).toBeVisible();

		// For someone who has lost everything
		await page.goto('/users');
		await userEntry(page).getByText(`${name} verwalten`).click();
		await userEntry(page).getByRole('button', { name: 'Zweiten Faktor ausschalten' }).click();
		await expect(userEntry(page)).not.toContainText('Zweiter Faktor');
		await userEntry(page).getByText(`${name} verwalten`).click();
		await userEntry(page).getByRole('button', { name: 'Passwort zurücksetzen' }).click();
		await firstPassword(page);
		await own.goto('/folders');
		await expect(own).toHaveURL('/login');
		await own.context().close();
	});
}

test('explains what is wrong', async ({ page }) => {
	await create(page, 'viewer');
	const form = page.locator('form', { hasText: 'Neuer Benutzer' });
	await form.getByLabel('Name').fill(name.toUpperCase());
	await form.getByRole('button', { name: 'Anlegen' }).click();
	await expect(form.getByRole('alert')).toHaveText('Diesen Namen gibt es schon.');

	await page.goto('/account/password');
	await page.getByLabel('Jetziges Passwort').fill(password);
	await page.getByLabel('Neues Passwort', { exact: false }).first().fill('lang genug');
	await page.getByLabel('Neues Passwort wiederholen').fill('lang genau');
	await page.getByRole('button', { name: 'Passwort ändern' }).click();
	await expect(page.getByRole('alert')).toContainText('verschieden');
});

test('fits on a phone', async ({ page }) => {
	await create(page, 'editor');
	await page.setViewportSize({ width: 360, height: 740 });
	for (const path of ['/account', '/account/password', '/account/two-factor', '/users']) {
		await page.goto(path);
		if (path === '/users') await userEntry(page).getByText(`${name} verwalten`).click();
		const width = await page.evaluate(() => document.documentElement.scrollWidth);
		expect(width, path).toBeLessThanOrEqual(360);
	}
});
