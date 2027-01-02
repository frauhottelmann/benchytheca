import { expect, type Page } from '@playwright/test';

export const password = process.env.E2E_PASSWORD ?? 'e2e-passwort';

/** Model folder of the tested instance, as seen from here */
export const modelsDir = process.env.E2E_MODELS_DIR ?? 'test-data/models';

export async function login(page: Page, value = password, name = 'admin') {
	await page.getByLabel('Name').fill(name);
	await page.getByLabel('Passwort').fill(value);
	await page.getByRole('button', { name: 'Anmelden' }).click();
}

/** Waits until the page shows the result of a scan that started after this call */
export async function scan(page: Page) {
	await expect(async () => {
		// Together, so that no waiting is left over when the button is disabled by another scan
		await Promise.all([
			page.waitForResponse((response) => new URL(response.url()).pathname === '/scan', {
				timeout: 2000
			}),
			page.getByRole('button', { name: 'Jetzt einlesen' }).click({ timeout: 1000 })
		]);
	}).toPass();
	// The page may still show the previous scan. The redirect after the click can interrupt WebKit here.
	await expect(async () => {
		await page.reload();
	}).toPass({ timeout: 10_000 });
	await expect(page.getByText('Zuletzt eingelesen')).toBeVisible({ timeout: 20_000 });
}
