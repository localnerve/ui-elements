/**
 * Test the core jump-scroll rendering and navigation.
 *
 * Copyright (c) 2017-2026 Alex Grant (@localnerve), LocalNerve LLC
 * Copyrights licensed under the BSD License. See the accompanying LICENSE file for terms.
 */

const { test, expect } = require('@playwright/test');

const baseUrl = 'http://localhost:3010/jump-scroll';

// Wait until the component has initialized and selected a current target.
async function waitForInit (page) {
  await page.waitForFunction(() => {
    const js = document.querySelector('jump-scroll');
    return js && js.currentTarget !== null;
  });
}

test.describe('jump-scroll core', () => {
  test('renders shadow controls with accessible names', async ({ page }) => {
    await page.goto(baseUrl);
    await waitForInit(page);

    const controls = await page.evaluate(() => {
      const js = document.querySelector('jump-scroll');
      const root = js.shadowRoot;
      const btns = Array.from(root.querySelectorAll('button')).map(b => b.textContent.trim());
      return {
        shadowMode: js.shadowRoot.mode,
        delegatesFocus: js.shadowRoot.delegatesFocus,
        buttonCount: btns.length,
        buttonNames: btns,
        hostLabel: js.getAttribute('aria-label')
      };
    });

    expect(controls.shadowMode).toBe('open');
    expect(controls.delegatesFocus).toBe(true);
    expect(controls.buttonCount).toBe(4);
    expect(controls.buttonNames).toEqual([
      'Scroll to start',
      'Scroll to previous',
      'Scroll to next',
      'Scroll to end'
    ]);
    expect(controls.hostLabel).toContain('Alternate scroller');
  });

  test('exposes aria slider state attributes', async ({ page }) => {
    await page.goto(baseUrl);
    await waitForInit(page);

    const aria = await page.evaluate(() => {
      const js = document.querySelector('jump-scroll');
      return {
        valuemin: js.getAttribute('aria-valuemin'),
        valuemax: js.getAttribute('aria-valuemax'),
        valuenow: js.getAttribute('aria-valuenow'),
        controls: js.getAttribute('aria-controls')
      };
    });

    // index.html has 7 <article> targets.
    expect(aria.valuemin).toBe('0');
    expect(aria.valuemax).toBe('6');
    expect(Number(aria.valuenow)).toBeGreaterThanOrEqual(0);
    expect(Number(aria.valuenow)).toBeLessThanOrEqual(6);
    expect(aria.controls).toBeTruthy();
  });

  test('aria-controls references an existing scroll container id', async ({ page }) => {
    await page.goto(baseUrl);
    await waitForInit(page);

    const resolves = await page.evaluate(() => {
      const js = document.querySelector('jump-scroll');
      const id = js.getAttribute('aria-controls');
      return id ? document.getElementById(id) !== null : false;
    });

    expect(resolves).toBe(true);
  });

  test('next button advances to the following article', async ({ page }) => {
    await page.goto(baseUrl);
    await waitForInit(page);

    const before = await page.evaluate(() =>
      Number(document.querySelector('jump-scroll').getAttribute('aria-valuenow')));

    await page.locator('.bc-next').click();

    await expect.poll(async () => page.evaluate(() =>
      Number(document.querySelector('jump-scroll').getAttribute('aria-valuenow'))),
      { timeout: 3000 }
    ).toBe(before + 1);
  });

  test('end button scrolls to the last article', async ({ page }) => {
    await page.goto(baseUrl);
    await waitForInit(page);

    await page.locator('.bc-end').click();

    await expect.poll(async () => page.evaluate(() =>
      document.querySelector('jump-scroll').currentTarget.textContent.trim()),
      { timeout: 3000 }
    ).toContain('Article 6');
  });

  test('start button scrolls to the first article', async ({ page }) => {
    await page.goto(baseUrl);
    await waitForInit(page);

    // Move away from the start first.
    await page.locator('.bc-end').click();
    await expect.poll(async () => page.evaluate(() =>
      Number(document.querySelector('jump-scroll').getAttribute('aria-valuenow'))),
      { timeout: 3000 }
    ).toBe(6);

    await page.locator('.bc-start > button').click();

    await expect.poll(async () => page.evaluate(() =>
      Number(document.querySelector('jump-scroll').getAttribute('aria-valuenow'))),
      { timeout: 3000 }
    ).toBe(0);
  });

  test('prev button returns to the previous article', async ({ page }) => {
    await page.goto(baseUrl);
    await waitForInit(page);

    // In "best" mode the top group (holding prev) is only interactive near the
    // end, so move there first to make the prev button clickable.
    await page.locator('.bc-end').click();
    await expect.poll(async () => page.evaluate(() =>
      Number(document.querySelector('jump-scroll').getAttribute('aria-valuenow'))),
      { timeout: 3000 }
    ).toBe(6);

    await page.locator('.bc-prev > button').click();

    await expect.poll(async () => page.evaluate(() =>
      Number(document.querySelector('jump-scroll').getAttribute('aria-valuenow'))),
      { timeout: 3000 }
    ).toBe(5);
  });

  test('anchor link navigation keeps currentTarget synchronized', async ({ page }) => {
    await page.goto(`${baseUrl}/nested.html`);
    await waitForInit(page);

    await page.click('a[href="#tl-2"]');

    await expect.poll(async () => page.evaluate(() => {
      const js = document.querySelector('jump-scroll');
      return js.currentTarget ? js.currentTarget.id : null;
    }), { timeout: 3000 }).toBe('tl-2');
  });
});