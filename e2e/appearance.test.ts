import { expect, test } from '@playwright/test';

for (const { locale, lang, button } of [
	{ locale: 'de-DE', lang: 'de', button: 'Anmelden' },
	{ locale: 'en-GB', lang: 'en', button: 'Sign in' },
	{ locale: 'fr-FR', lang: 'en', button: 'Sign in' }
]) {
	test.describe(`browser language ${locale}`, () => {
		test.use({ locale });

		test(`shows the app in ${lang}`, async ({ page }) => {
			await page.goto('/login');
			await expect(page.locator('html')).toHaveAttribute('lang', lang);
			await expect(page.getByRole('button', { name: button })).toBeVisible();
		});
	});
}

test('follows the system color scheme without a reload', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/login');
	await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(246, 247, 248)');
	await page.emulateMedia({ colorScheme: 'dark' });
	await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(20, 24, 27)');
});

for (const javaScriptEnabled of [true, false]) {
	test.describe(`language picker, JavaScript ${javaScriptEnabled ? 'on' : 'off'}`, () => {
		test.use({ javaScriptEnabled });

		test('overrides the browser language until set back to automatic', async ({ page }) => {
			await page.goto('/login');
			await page.getByRole('button', { name: 'English' }).click();
			await expect(page).toHaveURL('/login');
			await expect(page.locator('html')).toHaveAttribute('lang', 'en');
			await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();

			await page.goto('/login');
			await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute(
				'aria-pressed',
				'true'
			);
			await page.getByRole('button', { name: 'Automatic' }).click();
			await expect(page.getByRole('button', { name: 'Anmelden' })).toBeVisible();
		});
	});
}

test('language picker never redirects to another site', async ({ request, baseURL }) => {
	for (const next of [
		'https://example.com/',
		'//example.com',
		'/.//example.com',
		'/\\example.com'
	]) {
		const response = await request.post('/language', {
			form: { locale: 'en', next },
			headers: { origin: baseURL!, accept: 'text/html' },
			maxRedirects: 0
		});
		expect(response.status()).toBe(303);
		expect(response.headers().location).toBe('/');
	}
});
