import { expect, test } from '@playwright/test';
import { login } from './helpers.ts';

test('keeps what is entered while the page is still loading', async ({ page }) => {
	let release = () => {};
	const released = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/_app/**/*.js', async (route) => {
		await released;
		await route.continue();
	});
	await page.goto('/login', { waitUntil: 'commit' });
	await page.getByLabel('Name').fill('admin');
	await page.getByLabel('Passwort').fill('falsch');
	release();
	// All scripts are loaded, so the page has started
	await page.waitForLoadState('networkidle');
	await expect(page.getByLabel('Name')).toHaveValue('admin');
	await expect(page.getByLabel('Passwort')).toHaveValue('falsch');

	await login(page);
	await expect(page).toHaveURL('/folders');
});
