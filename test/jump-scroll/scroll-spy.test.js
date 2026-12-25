/**
 * Test jump-scroll scroll-spy (currentTarget tracking) behavior, including
 * regression coverage for the anchor-proximity selection fix.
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

test.describe('jump-scroll scroll-spy', () => {
  test('tracks currentTarget as the user scrolls down', async ({ page }) => {
    await page.goto(nestedUrl);
    await waitForInit(page);

    expect(await currentId(page)).toBe('tl-1');

    // Scroll into the first tall item; it should become current.
    await page.evaluate(() => {
      const el = document.getElementById('tl-1-item-1');
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + 400);
    });
    await expect.poll(() => currentId(page), { timeout: 3000 }).toBe('tl-1-item-1');
  });

  test('regression: tall nested target below the anchor does not steal currentTarget', async ({ page }) => {
    await page.goto(nestedUrl);
    await waitForInit(page);

    // Place the thin "Timeline 2" heading just above the anchor line, with the
    // tall nested item bleeding in below it. Pre-fix, the tall item (largest
    // intersection ratio) stole currentTarget here; the anchor-proximity fix
    // keeps focus on the heading the user navigated to.
    await page.evaluate(() => {
      const el = document.getElementById('tl-2');
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + 20);
    });

    await expect.poll(() => currentId(page), { timeout: 3000 }).toBe('tl-2');
  });

  test('nested target legitimately becomes current once it passes the anchor', async ({ page }) => {
    await page.goto(nestedUrl);
    await waitForInit(page);

    // Start from the heading-just-above-anchor position.
    await page.evaluate(() => {
      const el = document.getElementById('tl-2');
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + 20);
    });
    await expect.poll(() => currentId(page), { timeout: 3000 }).toBe('tl-2');

    // Continue scrolling down until the tall item crosses the anchor line.
    await page.evaluate(() => window.scrollBy(0, 900));

    await expect.poll(() => currentId(page), { timeout: 3000 }).toBe('tl-2-item-1');
  });

  test('scroll direction transitions are monotonic going down', async ({ page }) => {
    await page.goto(nestedUrl);
    await waitForInit(page);

    const seen = [];
    const record = async () => {
      const id = await currentId(page);
      if (seen[seen.length - 1] !== id) {
        seen.push(id);
      }
    };

    await record();
    const H = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y <= H; y += 250) {
      await page.evaluate(yy => window.scrollTo(0, yy), y);
      await page.waitForTimeout(120);
      await record();
    }

    // currentTarget indices must never move backwards during a downward sweep.
    const indexOf = id => page.evaluate(targetId => {
      // Re-derive index from aria-valuenow is unreliable across targets, so map
      // by DOM order of .ps targets instead.
      const targets = Array.from(document.querySelectorAll('.ps'));
      return targets.findIndex(el => el.id === targetId);
    }, id);

    let prevIndex = -1;
    for (const id of seen) {
      const idx = await indexOf(id);
      expect(idx, `target ${id} should not move backwards`).toBeGreaterThanOrEqual(prevIndex);
      prevIndex = idx;
    }
    expect(seen.length).toBeGreaterThan(2);
  });
});