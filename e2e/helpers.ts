import type { Page } from '@playwright/test';

export const password = process.env.E2E_PASSWORD ?? 'e2e-passwort';

/** Model folder of the tested instance, as seen from here */
export const modelsDir = process.env.E2E_MODELS_DIR ?? 'test-data/models';

export async function login(page: Page, value = password) {
	await page.getByLabel('Passwort').fill(value);
	await page.getByRole('button', { name: 'Anmelden' }).click();
}
