/**
 * Accessibility (axe-core) tests for the jump-scroll component fixtures.
 *
 * Runs axe inside the Playwright browser against the rendered pages so the
 * checks execute in CI alongside the rest of the suite. axe-core is provided
 * by the jump-scroll component package (@axe-core/cli's dependency).
 *
 * Copyright (c) 2017-2026 Alex Grant (@localnerve), LocalNerve LLC
 * Copyrights licensed under the BSD License. See the accompanying LICENSE file for terms.
 */

const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

const baseUrl = 'http://localhost:3010/jump-scroll';

// axe-core ships with the jump-scroll component package's dev dependencies.
const axeSource = fs.readFileSync(
  path.resolve(__dirname, '../../src/jump-scroll/node_modules/axe-core/axe.min.js'),
  'utf8'
);

async function waitForInit (page) {
  await page.waitForFunction(() => {
    const js = document.querySelector('jump-scroll');
    return js && js.currentTarget !== null;
  });
}

// Inject axe-core and run it, returning a normalized list of violations.
async function runAxe (page) {
  await page.addScriptTag({ content: axeSource });
  return page.evaluate(async () => {
    const results = await window.axe.run(document, { resultTypes: ['violations'] });
    return results.violations.map(v => ({
      id: v.id,
      impact: v.impact,
      description: v.description,
      nodes: v.nodes.map(n => n.html)
    }));
  });
}

test.describe('jump-scroll accessibility', () => {
  test('index fixture has no axe violations', async ({ page }) => {
    await page.goto(baseUrl);
    await waitForInit(page);
    // Allow the component to settle before auditing.
    await page.waitForTimeout(500);

    const violations = await runAxe(page);

    expect(violations).toEqual([]);
  });

  test('nested fixture has no axe violations', async ({ page }) => {
    await page.goto(`${baseUrl}/nested.html`);
    await waitForInit(page);
    await page.waitForTimeout(500);

    const violations = await runAxe(page);

    expect(violations).toEqual([]);
  });

  test('jump-scroll control passes axe with the control focused', async ({ page }) => {
    await page.goto(baseUrl);
    await waitForInit(page);

    // Focus into the shadow control to audit the interactive state.
    await page.locator('.bc-next').focus();
    await page.waitForTimeout(300);

    const violations = await runAxe(page);

    expect(violations).toEqual([]);
  });
});