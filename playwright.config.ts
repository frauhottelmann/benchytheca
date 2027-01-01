import { defineConfig, devices } from '@playwright/test';

// Set BASE_URL to test a running instance, for example the Docker container.
const external = process.env.BASE_URL;

export default defineConfig({
	testDir: 'e2e',
	globalSetup: './e2e/setup.ts',
	forbidOnly: !!process.env.CI,
	reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
	use: {
		locale: 'de-DE',
		baseURL: external ?? 'http://localhost:4173',
		trace: 'retain-on-failure',
		// There, Caddy uses a certificate of its own
		ignoreHTTPSErrors: external === 'https://localhost'
	},
	projects: [
		{ name: 'chromium', use: devices['Desktop Chrome'] },
		{
			name: 'firefox',
			use: {
				...devices['Desktop Firefox'],
				// Without a graphics card, Firefox only offers WebGL with a display. In CI, xvfb provides
				// one, see ci.yml.
				headless: !process.env.CI,
				launchOptions: { firefoxUserPrefs: { 'webgl.force-enabled': true } }
			}
		},
		{ name: 'webkit', use: devices['Desktop Safari'] }
	],
	webServer: external
		? undefined
		: {
				command: 'mkdir -p test-data/models && npm run build && node server.js',
				url: 'http://localhost:4173/healthz',
				env: {
					PORT: '4173',
					ORIGIN: 'http://localhost:4173',
					PASSWORD: process.env.E2E_PASSWORD ?? 'e2e-passwort',
					DATA_DIR: 'test-data/data',
					MODELS_DIR: 'test-data/models'
				}
			}
});
