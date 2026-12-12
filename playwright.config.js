const { defineConfig } = require('@playwright/test');
const path = require('path');

module.exports = defineConfig({
    testDir: './tests',
    timeout: 120000,
    use: {
        headless: true,
        launchOptions: {
            slowMo: 1000
        },
        viewport: { width: 1366, height: 850 },
        baseURL: 'file:///' + path.resolve(__dirname, 'index.html').replace(/\\/g, '/')
    },
    reporter: [['list']]
});
