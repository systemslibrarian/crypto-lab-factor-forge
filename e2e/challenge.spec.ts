import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const SOLUTION = readFileSync(new URL('../python/solutions/weak_factor.py', import.meta.url), 'utf8');
const STARTER = readFileSync(new URL('../python/starters/recover.py', import.meta.url), 'utf8');
const WORDS = JSON.parse(readFileSync(new URL('../python/fixtures/messages.json', import.meta.url), 'utf8')) as {
  errors: Record<string, string>;
  details: Record<string, string>;
};
const NEGATIVE = `def recover(oracle) -> tuple[bytes, bytes]:
    public = oracle.info()
    n = int(public["n"])
    width = public["factor_bytes"]
    return (1).to_bytes(width, "big"), n.to_bytes(width, "big")
`;

async function enter(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#challenge');
  await expect(page.locator('#student-code')).toBeVisible({ timeout: 180_000 });
}

async function runBatch(page: Page, source: string, trials: number): Promise<number> {
  await page.locator('#student-code').fill(source);
  await page.locator('#student-trials').fill(String(trials));
  await page.locator('#student-run').click();
  await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', { timeout: 240_000 });
  await expect(page.locator('#student-completed')).toHaveText(String(trials));
  return Number(await page.locator('#student-wins').textContent());
}

test.describe('Python weak-modulus factor-recovery Challenge', () => {
  test.setTimeout(360_000);

  test('uses the standard entry, final tab, lazy runtime, deep links and shared release', async ({ page }) => {
    const pyodideRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/pyodide/')) pyodideRequests.push(request.url());
    });
    await page.goto('.');
    await expect(page.locator('.cl-hero + .challenge-callout a')).toHaveText(
      '🎯 Challenge — write your own attack in Python and measure it →',
    );
    await expect(page.getByRole('tab').last()).toHaveText(/Challenge/);
    await expect(page.locator('#further-reading')).toBeVisible();
    await expect(page.locator('main #further-reading')).toHaveCount(0);
    expect(pyodideRequests).toEqual([]);

    for (const anchor of ['student-adversary', 'attack-challenge', 'challenge']) {
      await page.goto(`./#${anchor}`);
      await expect(page).toHaveURL(/#challenge$/);
      await expect(page.getByRole('tab', { name: /Challenge/ })).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator('#student-code')).toBeVisible({ timeout: 180_000 });
    }
    await expect(page.locator('#challenge h2').first()).toHaveText('Challenge');
    await expect(page.locator('.challenge-kind')).toHaveText('Recover');
    await expect(page.locator('.challenge-level')).toHaveText('Intermediate');
    await expect(page.locator('#challenge')).toHaveAttribute('data-language', 'python');
    await expect(page.locator('input[name="student-language"]')).toHaveCount(0);
    await expect(page.locator('#student-code')).toHaveValue(/^def recover\(oracle\) -> tuple\[bytes, bytes\]:/);
    expect(
      await page.locator('[data-challenge-part]').evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLElement).dataset.challengePart),
      ),
    ).toEqual(['title', 'goal', 'intro', 'reference', 'editor', 'execution', 'results', 'solution', 'share', 'kit']);
    await expect(page.locator('#student-python-kit a')).toHaveAttribute('href', 'factor-forge-python-kit.zip');
    await expect(page.locator('#challenge')).toHaveAttribute('data-runner-release', '2026.12.10.1');
    expect(pyodideRequests).toEqual([]);
  });

  test('the structural attack recovers every generated pair and the negative control never wins', async ({ page }) => {
    await enter(page);
    expect(await runBatch(page, SOLUTION, 10)).toBe(10);
    const firstId = await page.locator('#student-state').getAttribute('data-run-id');
    expect(await runBatch(page, NEGATIVE, 10)).toBe(0);
    expect(await page.locator('#student-state').getAttribute('data-run-id')).not.toBe(firstId);
    await expect(page.locator('#student-stat-explanation')).toContainText('fresh games in which your program returned two primes');
  });

  test('the starter prints N, loses with a reason, and the quick reference fits this game', async ({ page }) => {
    await enter(page);
    await expect(page.locator('#student-code')).toHaveValue(STARTER);
    expect(await runBatch(page, STARTER, 10)).toBe(0);
    const printed = page.getByRole('region', { name: 'Printed text of the last game' });
    await expect(printed).toContainText(/n = \d{154,155} weakness: (close-primes|smooth-pminus1)/);
    await expect(page.locator('#student-trial')).toContainText(WORDS.details.order!);
    await expect(page.locator('#student-trace')).toContainText('smooth_bound: 10000');
    const reference = page.locator('#student-python-reference');
    await expect(reference).toContainText('returns two byte strings');
    await expect(reference).not.toContainText('recover returns bytes');
  });

  test('edits retire results, no-op events preserve them, reruns are fresh and duplicates are ignored', async ({ page }) => {
    await enter(page);
    await page.locator('#student-code').fill(NEGATIVE);
    await page.locator('#student-trials').fill('10');
    await page.locator('#student-run').click();
    await page.locator('#student-run').dispatchEvent('click');
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', { timeout: 240_000 });
    const first = await page.locator('#student-state').getAttribute('data-run-id');
    await expect(page.locator('#student-batches-attempted')).toHaveText('1');
    await page.locator('#student-code').dispatchEvent('input');
    await page.locator('#student-trials').dispatchEvent('input');
    await expect(page.locator('#student-state')).toHaveAttribute('data-run-id', first!);
    await page.locator('#student-run').click();
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', { timeout: 240_000 });
    expect(await page.locator('#student-state').getAttribute('data-run-id')).not.toBe(first);
    await expect(page.locator('#student-batches-attempted')).toHaveText('2');
    await page.locator('#student-code').fill(`${NEGATIVE}\n# changed\n`);
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'retired');
    await expect(page.locator('#student-state')).toContainText('Run again');
  });

  test('wrong schemas, over-budget calls and student exceptions fail closed with their cause', async ({ page }) => {
    await enter(page);
    const sources: readonly [string, string][] = [
      ['def recover(oracle) -> tuple[bytes, bytes]:\n    return bytes(1)\n', 'must return tuple[bytes, bytes]'],
      [`def recover(oracle) -> tuple[bytes, bytes]:
    public = oracle.info()
    for _ in range(5):
        oracle.gcd("1")
    width = public["factor_bytes"]
    return bytes(width), bytes(width)
`, 'Over budget'],
      ["def recover(oracle) -> tuple[bytes, bytes]:\n    raise ValueError('student boom')\n", 'student boom'],
      ['def recover(oracle) -> tuple[bytes, bytes]:\n    return "3", "5"\n', 'The smaller factor that recover(oracle) returns must be bytes'],
      ['def recover(oracle) -> tuple[bytes, bytes]:\n    return oracle._p, oracle._q\n', "The oracle has no method '_p'"],
      // The first broken rule ends the game even when the program catches the error.
      [`def recover(oracle) -> tuple[bytes, bytes]:
    try:
        oracle.gcd("01")
    except Exception:
        pass
    width = oracle.info()["factor_bytes"]
    return bytes(width), bytes(width)
`, WORDS.errors.gcd_input!],
    ];
    for (const [source, message] of sources) {
      await page.locator('#student-code').fill(source);
      await page.locator('#student-run').click();
      await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 240_000 });
      await expect(page.locator('#student-state')).toContainText(message);
      await expect(page.locator('#student-completed')).toHaveText('0');
    }
  });

  test('timeout terminates the worker and a later run starts clean', async ({ page }) => {
    await enter(page);
    await page.locator('#student-code').fill('def recover(oracle) -> tuple[bytes, bytes]:\n    while True:\n        pass\n');
    await page.locator('#student-run').click();
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 180_000 });
    await expect(page.locator('#student-state')).toContainText('time limit');
    expect(await runBatch(page, NEGATIVE, 10)).toBe(0);
  });

  test('runtime-load failure names the cause, links the kit, and later recovers', async ({ page }) => {
    await page.route('**/pyodide/**', (route) => route.fulfill({ status: 404, body: 'gone' }));
    await enter(page);
    await page.locator('#student-code').fill(NEGATIVE);
    await page.locator('#student-run').click();
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 60_000 });
    await expect(page.locator('#student-state')).toContainText('Python could not be loaded');
    await expect(page.locator('#student-python-fallback a')).toHaveAttribute('href', 'factor-forge-python-kit.zip');
    await page.unroute('**/pyodide/**');
    expect(await runBatch(page, NEGATIVE, 10)).toBe(0);
  });

  test('sharing stores only code, rejects oversized source and never auto-runs imported code', async ({ page, context }) => {
    await enter(page);
    await page.locator('#student-code').fill(`# ${'x'.repeat(9000)}\n${NEGATIVE}`);
    await page.locator('#student-share').click();
    await expect(page.locator('#student-share-status')).toContainText('too long to share as a link');

    await page.locator('#student-code').fill(NEGATIVE);
    await page.locator('#student-share').click();
    const link = await page.locator('#student-share-link').inputValue();
    const url = new URL(link);
    expect(url.search).toBe('');
    expect(url.hash.startsWith('#share=')).toBe(true);
    const second = await context.newPage();
    const requests: string[] = [];
    second.on('request', (request) => requests.push(request.url()));
    await second.goto(link);
    await expect(second.locator('#student-code')).toHaveValue(NEGATIVE);
    await expect(second.locator('#student-share-status')).toContainText('It has not been run');
    await expect(second.locator('#student-attempted')).toHaveText('0');
    expect(requests.some((request) => request.includes('share='))).toBe(false);
    expect(requests.some((request) => request.includes('/pyodide/'))).toBe(false);
    await second.close();
  });
});
