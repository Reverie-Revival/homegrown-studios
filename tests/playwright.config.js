// @ts-check
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: '.',
  testMatch: '*.spec.js',
  timeout: 60_000,
  reporter: [['list']],
  // Serve the app (the folder above tests/) on localhost, which counts as a secure page for the mic.
  webServer: {
    command: 'python3 -m http.server 8123 --bind 127.0.0.1 --directory ..',
    url: 'http://127.0.0.1:8123/index.html',
    reuseExistingServer: true,
  },
  use: {
    baseURL: 'http://127.0.0.1:8123',
    permissions: ['microphone'],
    viewport: { width: 1280, height: 800 },
    launchOptions: {
      // Chromium's fake microphone: no real mic needed, no permission popup.
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    },
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
