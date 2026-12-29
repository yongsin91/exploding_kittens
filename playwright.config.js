// Playwright configuration for Exploding Kittens E2E tests
const {defineConfig} = require('@playwright/test');
const path = require('path');

module.exports = defineConfig({
    testDir: './test/e2e',
    timeout: 30000,
    expect: {timeout: 10000},
    fullyParallel: false,
    retries: 0,
    workers: 1,
    reporter: [['list'], ['html', {open: 'never'}]],
    use: {
        actionTimeout: 10000,
        navigationTimeout: 15000,
        headless: true,
        viewport: {width: 1280, height: 720},
        screenshot: 'only-on-failure',
        trace: 'retain-on-failure',
        baseURL: 'http://localhost:8765'
    },
    webServer: {
        command: 'python3 -m http.server 8765',
        port: 8765,
        reuseExistingServer: true,
        cwd: path.resolve(__dirname),
        timeout: 10000
    },
    projects: [
        {
            name: 'chromium',
            use: {browserName: 'chromium'}
        }
    ]
});
