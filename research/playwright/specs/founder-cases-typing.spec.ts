import { test, expect, type Page } from '@playwright/test';
import { defaultCorpus, installMockTauri } from '../fixtures/mock-tauri';

/**
 * FOUNDER-CASES.md rows 1, 2, 3, 4 and 7: the typing engine and the /study
 * remix toggle, checked in the browser with the mocked Tauri runtime.
 * No observations are recorded; these are assertions only.
 */

async function openDoc(page: Page, text: string) {
  await installMockTauri(
    page,
    defaultCorpus({
      documents: [{ id: 1, source_path: '/notes/test.md', kind: 'md', text }]
    })
  );
  await page.goto('/study');
  await page.waitForSelector('.docs li');
  await page.locator('.docs li button').first().click();
  await page.waitForURL('**/practice/session');
  await page.waitForSelector('.typing-surface');
}

const key = (page: Page, k: string) =>
  page.evaluate((k) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })), k);
const composed = (page: Page, data: string) =>
  page.evaluate((data) => window.dispatchEvent(new CompositionEvent('compositionend', { data, bubbles: true })), data);

test.describe('founder cases: typing engine', () => {
  test('Czech ABC dead key ˇ then composed ř counts as correct', async ({ page }) => {
    await openDoc(page, 'řídí celý svět kolem sebe.');
    await key(page, 'ˇ'); // standalone caron: ignored, cursor stays
    await expect(page.locator('.char.cursor')).toHaveAttribute('data-char-index', '0');
    await composed(page, 'ř');
    await expect(page.locator('.char[data-char-index="0"]')).toHaveClass(/correct/);
    await expect(page.locator('.char[data-char-index="0"]')).not.toHaveClass(/wrong/);
    await expect(page.locator('.char.cursor')).toHaveAttribute('data-char-index', '1');
  });

  test('Slovak multi-stroke ů counts as one correct keystroke', async ({ page }) => {
    await openDoc(page, 'ůžasný den byl dnes tady.');
    await key(page, 'Dead');
    await key(page, '\u030a'); // combining ring above
    await key(page, '˚'); // spacing ring above
    await expect(page.locator('.char.cursor')).toHaveAttribute('data-char-index', '0');
    await composed(page, 'ů');
    await expect(page.locator('.char[data-char-index="0"]')).toHaveClass(/correct/);
    await expect(page.locator('.char.cursor')).toHaveAttribute('data-char-index', '1');
  });

  test('H₂O and m² show typable characters and "H2O" counts as correct', async ({ page }) => {
    await openDoc(page, 'Voda H₂O má plochu 3 m² a pomlčku – tady.');
    const shown = (await page.locator('.typing-surface .char').allTextContents()).join('');
    expect(shown).toContain('H2O');
    expect(shown).toContain('m2');
    expect(shown).not.toMatch(/[₂²–]/);
    for (const ch of 'Voda H2O') {
      await page.keyboard.type(ch);
    }
    const wrong = await page.locator('.char.wrong').count();
    expect(wrong).toBe(0);
    await expect(page.locator('.char.correct')).toHaveCount(8);
  });

  test('typing view: spaces render as a visible glyph and stay separate; words do not wrap inside', async ({ page }) => {
    await openDoc(page, 'Dlouhá věta s mnoha slovy za sebou.');
    expect(await page.locator('.char.space').count()).toBeGreaterThanOrEqual(5);
    expect(await page.locator('.word').first().evaluate((e) => getComputedStyle(e).whiteSpace)).toBe('nowrap');
  });
});

test('study remix toggle is on for a student with no API key and no subscription', async ({ page }) => {
  await installMockTauri(
    page,
    defaultCorpus({
      documents: [{ id: 1, source_path: '/notes/test.md', kind: 'md', text: 'Dlouhá věta s mnoha slovy za sebou.' }]
    })
  );
  await page.goto('/study');
  await page.waitForSelector('.strategies');
  const toggle = page.locator('label.adv-toggle', { hasText: 'Remix' }).locator('input');
  await expect(toggle).toBeEnabled();
});
