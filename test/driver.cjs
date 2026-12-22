'use strict';

// Test only. Requires playwright-core and an isolated VS Code instance.
// Accept only the local DevTools endpoint recorded in this run's launch log.
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const [log, installed] = process.argv.slice(2);
  const endpoint = fs.readFileSync(log, 'utf8').match(/DevTools listening on (ws:\/\/127\.0\.0\.1:[\d]+\S*)/);
  assert.ok(endpoint);
  const browser = await chromium.connectOverCDP(endpoint[1]);
  try {
    const page = browser.contexts()[0].pages().find(p => p.url().includes('workbench'));
    for (const type of ['ORDERS', 'ORDRSP', 'ORDERS', 'ORDRSP']) {
      const field = page.locator('.quick-input-widget input:visible').first();
      await field.waitFor({ timeout: 8000 });
      await field.fill(path.join(installed, 'examples', type + '.edi'));
      await page.waitForTimeout(800);
      await field.press('Enter');
      await page.waitForTimeout(400);
    }
    await page.getByText(/Save the selected source files|Ausgewählte Quelldateien speichern/).first()
      .waitFor({ timeout: 1800 });
    console.log('PASS unsaved-input warning visible');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
