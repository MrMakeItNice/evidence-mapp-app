import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const pageHtml = await readFile(new URL('../research-quality.html', import.meta.url), 'utf8');
const cases = Array.from({ length: 38 }, (_, i) => ({
  id: String(i + 1),
  case_number: i + 1,
  title: 'Sample case ' + (i + 1)
}));
const browser = await chromium.launch();
try {
  for (const width of [320, 768, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    await page.route('**/*', route => {
      if (route.request().url().endsWith('/api/cases')) {
        return route.fulfill({ json: cases, headers: { 'Access-Control-Allow-Origin': '*' } });
      }
      if (route.request().isNavigationRequest()) {
        return route.fulfill({ contentType: 'text/html', body: pageHtml });
      }
      return route.abort();
    });
    await page.goto('http://atlas.test/evidence-mapp-app/research-quality.html');
    const more = page.getByRole('button', { name: 'Show more' });
    for (const first of [19, 37]) {
      await more.press('Enter');
      const heading = page.getByRole('heading', { name: 'Case #' + first + ' · Sample case ' + first, exact: true });
      await heading.waitFor();
      assert.ok(await heading.evaluate(el => el === document.activeElement));
      assert.equal(await heading.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
      await page.keyboard.press('Tab');
      assert.equal(await page.locator(':focus').getAttribute('href'), './discover.html?case=' + first + '#history');
    }
    assert.ok(await more.isHidden());
    await page.close();
    console.log('PASS: next batch and final batch keyboard focus at ' + width + 'px');
  }
} finally {
  await browser.close();
}
