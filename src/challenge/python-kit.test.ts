import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { CHALLENGE_GCD_BUDGET, CHALLENGE_PUBLIC_LIMIT, CHALLENGE_SMOOTH_BOUND } from './factor-recovery';

const kit = resolve('python');
const read = (path: string): string => readFileSync(resolve(kit, path), 'utf8');

// The kit needs Python 3.10 or newer. Where python3 is missing, the last test is reported as skipped.
const python = spawnSync('python3', ['-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)'], { encoding: 'utf8' });
const pythonReady = !python.error && python.status === 0;

describe('take-home Python kit', () => {
  it('ships the helpers that the page loads', () => {
    expect(read('labkit/helpers.py')).toBe(readFileSync(resolve('node_modules/crypto-lab-hidden-bit/python/labkit/helpers.py'), 'utf8'));
  });

  it('keeps the limits of the page', () => {
    expect(read('run_game.py')).toContain('TIME_LIMIT = 4.0 ');
    expect(read('oracle.py')).toMatch(new RegExp(`^GCD_BUDGET = ${CHALLENGE_GCD_BUDGET} `, 'm'));
    expect(read('oracle.py')).toMatch(new RegExp(`^PUBLIC_LIMIT = ${CHALLENGE_PUBLIC_LIMIT} `, 'm'));
    expect(read('oracle.py').replaceAll('_000', '000')).toMatch(new RegExp(`^SMOOTH_BOUND = ${CHALLENGE_SMOOTH_BOUND} `, 'm'));
  });

  it.skipIf(!pythonReady)('passes its own tests (python3 -m unittest)', () => {
    const run = spawnSync('python3', ['-m', 'unittest', 'discover', '-s', 'tests'], {
      cwd: kit, encoding: 'utf8', timeout: 120_000, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
    });
    const summary = run.stderr.trim().split('\n').slice(-3).join(' | ');
    console.log(`python kit: ${summary}`);
    expect(run.status, run.stderr.slice(-3000)).toBe(0);
  }, 150_000);
});
