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
