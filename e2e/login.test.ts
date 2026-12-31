import { expect, test, type Page } from '@playwright/test';

const password = process.env.E2E_PASSWORD ?? 'e2e-passwort';

async function login(page: Page, value: string) {
	await page.getByLabel('Passwort').fill(value);
	await page.getByRole('button', { name: 'Anmelden' }).click();
}

test('signs in, stays signed in and signs out', async ({ page }) => {
	const problems: string[] = [];
	page.on('pageerror', (error) => problems.push(error.message));
	page.on('console', (message) => {
		// The rejected password is reported by the browser as a failed request
		if (message.type() === 'error' && !message.text().includes('400')) {
			problems.push(message.text());
		}
	});

	await page.goto('/');
	await expect(page).toHaveURL('/login');

	await login(page, 'falsch');
	await expect(page.getByRole('alert')).toHaveText('Das Passwort stimmt nicht.');

	await login(page, password);
	await expect(page).toHaveURL('/');
	await expect(page.getByRole('heading', { name: 'Modelle' })).toBeVisible();

	await page.reload();
	await expect(page.getByRole('heading', { name: 'Modelle' })).toBeVisible();

	await page.getByRole('button', { name: 'Abmelden' }).click();
	await expect(page).toHaveURL('/login');
	await page.goto('/');
	await expect(page).toHaveURL('/login');

	expect(problems).toEqual([]);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('signs in', async ({ page }) => {
		await page.goto('/login');
		await login(page, password);
		await expect(page).toHaveURL('/');
		await expect(page.getByRole('heading', { name: 'Modelle' })).toBeVisible();
	});
});

test('rejects logins sent from another site', async ({ request }) => {
	const response = await request.post('/login', {
		form: { password },
		headers: { origin: 'https://example.com' }
	});
	expect(response.status()).toBe(403);
});
