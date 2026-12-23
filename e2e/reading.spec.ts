import { expect, test } from '@playwright/test';

const EXPECTED = [
  'https://doi.org/10.1007/3-540-39757-4_17',
  'https://doi.org/10.2307/1971363',
  'https://doi.org/10.1007/BF01933667',
  'https://eprint.iacr.org/2023/026',
  'https://doi.org/10.1017/S0305004100049252',
  'https://doi.org/10.1090/S0025-5718-1982-0658227-7',
  'https://doi.org/10.1109/SFCS.1994.365700',
  'https://www.usenix.org/conference/usenixsecurity12/technical-sessions/presentation/heninger',
] as const;

test('Further reading is visible outside main with pinned sources and matching DOI text', async ({ page }) => {
  await page.goto('.');
  const section = page.locator('#further-reading');
  await expect(section).toBeVisible();
  await expect(page.locator('main #further-reading')).toHaveCount(0);
  await expect(section.getByRole('heading', { name: 'Further reading' })).toBeVisible();
  await expect(section.locator('li')).toHaveCount(EXPECTED.length);
  expect(await section.locator('li > a').evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href))).toEqual(EXPECTED);
  for (const link of await section.locator('a[href^="https://doi.org/"]').all()) {
    const href = await link.getAttribute('href');
    await expect(link).toHaveText(`doi:${href!.replace('https://doi.org/', '')}`);
  }

  await page.getByRole('tab', { name: /Challenge/ }).click();
  await expect(section).toBeVisible();
});
