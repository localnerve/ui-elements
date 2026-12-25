/**
 * Test the jump-scroll public API and interaction surface:
 * keyboard shortcuts, currentTarget/jumpScroll validation, display modes,
 * colormap, and the custom `target` selector.
 *
 * Copyright (c) 2017-2026 Alex Grant (@localnerve), LocalNerve LLC
 * Copyrights licensed under the BSD License. See the accompanying LICENSE file for terms.
 */

const { test, expect } = require('@playwright/test');

const baseUrl = 'http://localhost:3010/jump-scroll';
const nestedUrl = `${baseUrl}/nested.html`;

async function waitForInit (page) {
  await page.waitForFunction(() => {
    const js = document.querySelector('jump-scroll');
    return js && js.currentTarget !== null;
  });
}

function currentId (page) {
  return page.evaluate(() => {
    const js = document.querySelector('jump-scroll');
    return js.currentTarget ? js.currentTarget.id : null;
  });
}

function valuenow (page) {
  return page.evaluate(() =>
    Number(document.querySelector('jump-scroll').getAttribute('aria-valuenow')));
}

test.describe('jump-scroll keyboard', () => {
  test('PageDown advances to the next target', async ({ page }) => {
    await page.goto(nestedUrl);
    await waitForInit(page);

    const before = await valuenow(page);
    await page.keyboard.press('PageDown');

    await expect.poll(() => valuenow(page), { timeout: 3000 }).toBe(before + 1);
  });

  test('PageUp returns to the previous target', async ({ page }) => {
    await page.goto(nestedUrl);
    await waitForInit(page);

    await page.keyboard.press('PageDown');
    await expect.poll(() => valuenow(page), { timeout: 3000 }).toBe(1);

    await page.keyboard.press('PageUp');
    await expect.poll(() => valuenow(page), { timeout: 3000 }).toBe(0);
  });

  test('Shift+PageDown scrolls to the last target', async ({ page }) => {
    await page.goto(nestedUrl);
    await waitForInit(page);

    await page.keyboard.press('Shift+PageDown');

    // Last target is tl-3-item-2 (index 8 of 9).
    await expect.poll(() => currentId(page), { timeout: 3000 }).toBe('tl-3-item-2');
  });

  test('Shift+PageUp scrolls to the first target', async ({ page }) => {
    await page.goto(nestedUrl);
    await waitForInit(page);

    await page.keyboard.press('Shift+PageDown');
    await expect.poll(() => currentId(page), { timeout: 3000 }).toBe('tl-3-item-2');

    await page.keyboard.press('Shift+PageUp');
    await expect.poll(() => valuenow(page), { timeout: 3000 }).toBe(0);
  });
});

test.describe('jump-scroll API validation', () => {
  test('currentTarget setter ignores an unknown element', async ({ page }) => {
    await page.goto(nestedUrl);
    await waitForInit(page);

    const result = await page.evaluate(() => {
      const js = document.querySelector('jump-scroll');
      const before = js.currentTarget;
      js.currentTarget = document.body;
      return js.currentTarget === before;
    });

    expect(result).toBe(true);
  });

  test('jumpScroll ignores an unknown element', async ({ page }) => {
    await page.goto(nestedUrl);
    await waitForInit(page);

    const result = await page.evaluate(() => {
      const js = document.querySelector('jump-scroll');
      const before = js.currentTarget;
      js.jumpScroll(document.body);
      return js.currentTarget === before;
    });

    expect(result).toBe(true);
  });

  test('currentTarget setter and jumpScroll do not throw before init', async ({ page }) => {
    await page.goto(nestedUrl, { waitUntil: 'domcontentloaded' });

    const result = await page.evaluate(() => {
      const js = document.querySelector('jump-scroll');
      let threw = null;
      try {
        js.currentTarget = document.body;
        js.jumpScroll(document.body);
      } catch (e) {
        threw = e.message;
      }
      return threw;
    });

    expect(result).toBe(null);
  });

  test('jumpScroll navigates to a known target', async ({ page }) => {
    await page.goto(baseUrl);
    await waitForInit(page);

    await page.evaluate(() => {
      document.querySelector('jump-scroll').jumpScroll(document.querySelector('.fifth'));
    });

    await expect.poll(() => page.evaluate(() =>
      document.querySelector('jump-scroll').currentTarget.getAttribute('class')
    ), { timeout: 3000 }).toContain('fifth');
  });
});

// Scroll to a mid position within a tall item and wait for the control to
// settle into the "mid" state (IntersectionObserver + rest-timer are async).
async function scrollToMid (page) {
  await page.evaluate(() => {
    const el = document.getElementById('tl-2-item-1');
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + 300);
  });
  await expect.poll(() => page.evaluate(() =>
    document.querySelector('jump-scroll').shadowRoot.querySelector('.container').classList.contains('mid')
  ), { timeout: 3000 }).toBe(true);
}

test.describe('jump-scroll display modes', () => {
  test('display="both" shows both button groups at mid position', async ({ page }) => {
    await page.goto(nestedUrl);
    await waitForInit(page);
    await scrollToMid(page);

    await page.evaluate(() => {
      document.querySelector('jump-scroll').display = 'both';
    });

    await expect.poll(() => page.evaluate(() => {
      const c = document.querySelector('jump-scroll').shadowRoot.querySelector('.container');
      const top = c.querySelector('.top button');
      const bot = c.querySelector('.bot button');
      return c.classList.contains('both') &&
        top.getAttribute('aria-hidden') === 'false' &&
        bot.getAttribute('aria-hidden') === 'false' &&
        !top.hasAttribute('disabled') &&
        !bot.hasAttribute('disabled');
    }), { timeout: 3000 }).toBe(true);
  });

  test('display="best" shows a single directional group at mid', async ({ page }) => {
    await page.goto(nestedUrl);
    await waitForInit(page);
    await scrollToMid(page);

    const state = await page.evaluate(() => {
      const c = document.querySelector('jump-scroll').shadowRoot.querySelector('.container');
      const top = c.querySelector('.top button');
      const bot = c.querySelector('.bot button');
      return {
        isBest: c.classList.contains('best'),
        isMid: c.classList.contains('mid'),
        topHidden: top.getAttribute('aria-hidden'),
        botHidden: bot.getAttribute('aria-hidden')
      };
    });

    expect(state.isBest).toBe(true);
    expect(state.isMid).toBe(true);
    // Exactly one group is interactive in "best" mode at mid.
    const hidden = [state.topHidden, state.botHidden].filter(v => v === 'true');
    expect(hidden.length).toBe(1);
  });
});

test.describe('jump-scroll colormap', () => {
  test('control background maps to the colormap color over a region', async ({ page }) => {
    await page.goto(nestedUrl);
    await waitForInit(page);

    // Scroll so the colored region crosses the control.
    await page.evaluate(() => {
      const el = document.getElementById('cm-region');
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 100);
    });

    await expect.poll(() => page.evaluate(() =>
      document.querySelector('jump-scroll').shadowRoot.querySelector('.container')
        .style.getPropertyValue('--js-bg-color')
    ), { timeout: 3000 }).toBe('#1e6fb8');
  });

  test('control background resets after leaving the colormap region', async ({ page }) => {
    await page.goto(nestedUrl);
    await waitForInit(page);

    await page.evaluate(() => {
      const el = document.getElementById('cm-region');
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 100);
    });
    await expect.poll(() => page.evaluate(() =>
      document.querySelector('jump-scroll').shadowRoot.querySelector('.container')
        .style.getPropertyValue('--js-bg-color')
    ), { timeout: 3000 }).toBe('#1e6fb8');

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

    await expect.poll(() => page.evaluate(() =>
      document.querySelector('jump-scroll').shadowRoot.querySelector('.container')
        .style.getPropertyValue('--js-bg-color')
    ), { timeout: 3000 }).toBe('');
  });
});

test.describe('jump-scroll custom target', () => {
  test('changing the target selector rebuilds the target map', async ({ page }) => {
    await page.goto(nestedUrl);
    await waitForInit(page);

    // Default target is ".ps" (9 targets, valuemax 8).
    expect(await valuenow(page)).toBeGreaterThanOrEqual(0);
    const initialMax = await page.evaluate(() =>
      document.querySelector('jump-scroll').getAttribute('aria-valuemax'));
    expect(initialMax).toBe('8');

    await page.evaluate(() => {
      document.querySelector('jump-scroll').target = '.vt-item';
    });

    // ".vt-item" matches 6 targets, so valuemax should become 5.
    await expect.poll(() => page.evaluate(() =>
      document.querySelector('jump-scroll').getAttribute('aria-valuemax')
    ), { timeout: 3000 }).toBe('5');

    const currentIsVtItem = await page.evaluate(() => {
      const js = document.querySelector('jump-scroll');
      return js.currentTarget && js.currentTarget.classList.contains('vt-item');
    });
    expect(currentIsVtItem).toBe(true);
  });
});