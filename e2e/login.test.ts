import { expect, test, type Page } from '@playwright/test';
import { login, password } from './helpers.ts';

/**
 * Leaving a page while it still loads its scripts or the progress of a scan works, but Firefox
 * logs an error for the request that was cut off.
 */
async function settled(page: Page) {
	await expect(page.getByText('Zuletzt eingelesen')).toBeVisible({ timeout: 20_000 });
	await page.waitForLoadState('networkidle');
}

test('signs in, stays signed in and signs out', async ({ page }) => {
	const problems: string[] = [];
	page.on('pageerror', (error) => problems.push(error.message));
	page.on('console', async (message) => {
		// The rejected password is reported by the browser as a failed request
		if (message.type() !== 'error' || message.text().includes('400')) return;
		const { url, lineNumber } = message.location();
		const index = problems.push(`${message.text()} (${url}:${lineNumber})`) - 1;
		// Firefox does not include the text of error objects
		const details = message.args().map((arg) => arg.evaluate(String).catch(() => 'gone'));
		problems[index] += ` ${(await Promise.all(details)).join(' ')}`;
	});

	await page.goto('/');
	await expect(page).toHaveURL('/login');

	await login(page, 'falsch');
	await expect(page.getByRole('alert')).toHaveText('Name oder Passwort stimmt nicht.');
	await page.waitForLoadState('networkidle');

	await login(page, password);
	await expect(page).toHaveURL('/folders');
	await expect(page.getByRole('heading', { name: 'Modelle' })).toBeVisible();
	await settled(page);

	await page.reload();
	await expect(page.getByRole('heading', { name: 'Modelle' })).toBeVisible();
	await settled(page);

	await page.getByRole('button', { name: 'Abmelden' }).click();
	await expect(page).toHaveURL('/login');
	await page.waitForLoadState('networkidle');
	await page.goto('/');
	await expect(page).toHaveURL('/login');

	expect(problems).toEqual([]);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('signs in', async ({ page }) => {
		await page.goto('/login');
		await login(page, password);
		await expect(page).toHaveURL('/folders');
		await expect(page.getByRole('heading', { name: 'Modelle' })).toBeVisible();
	});
});

test('explains when the address does not match the settings', async ({ page, baseURL }) => {
	await page.goto('/login');
	await page.waitForLoadState('networkidle');
	await expect(page.getByText('andere Adresse')).toHaveCount(0);

	const address = baseURL!.replace('localhost', '127.0.0.1');
	await page.goto(`${address}/login`);
	const warning = page.getByRole('alert').filter({ hasText: 'andere Adresse' });
	await expect(warning).toContainText(`ORIGIN=${address}`);
	await expect(warning.getByRole('link')).toHaveAttribute('href', baseURL!);

	await login(page, password);
	await expect(page.getByRole('heading', { name: 'Etwas ist schiefgelaufen.' })).toBeVisible();
	await expect(warning).toBeVisible();
});

test('rejects logins sent from another site', async ({ request }) => {
	const response = await request.post('/login', {
		form: { name: 'admin', password },
		headers: { origin: 'https://example.com' }
	});
	expect(response.status()).toBe(403);
});
