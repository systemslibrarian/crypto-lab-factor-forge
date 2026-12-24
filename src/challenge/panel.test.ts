import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { factorExercise, PYTHON_STARTER, PYTHON_WEAK_FACTOR } from '../student-challenge';
import { CHALLENGE_GCD_BUDGET, CHALLENGE_PUBLIC_LIMIT, CHALLENGE_WORDS } from './factor-recovery';

const read = (path: string): string => readFileSync(resolve(path), 'utf8');

describe('Challenge panel text', () => {
  it('shows the kit starter and worked solution, and the starter holds no attack', () => {
    expect(PYTHON_STARTER).toBe(read('python/starters/recover.py'));
    expect(PYTHON_WEAK_FACTOR).toBe(read('python/solutions/weak_factor.py'));
    expect(factorExercise.python?.starter).toBe(PYTHON_STARTER);
    expect(factorExercise.worked?.pythonSource).toBe(PYTHON_WEAK_FACTOR);
    expect(PYTHON_STARTER).toContain('# TODO');
    expect(PYTHON_STARTER).not.toMatch(/isqrt|pow\(|close-primes|smooth-pminus1/);
  });

  it('states the limits that the code uses, and asks for a prediction', () => {
    expect(factorExercise.id).toBe(CHALLENGE_WORDS.exercise);
    expect(factorExercise.card?.budget).toContain(`${CHALLENGE_GCD_BUDGET} calls to oracle.gcd`);
    expect(factorExercise.card?.budget).toContain(`at most ${CHALLENGE_PUBLIC_LIMIT} times`);
    expect(factorExercise.card?.construction).toContain('about 512 bits');
    expect(factorExercise.card?.predict.trim().endsWith('?')).toBe(true);
    expect(factorExercise.card?.predict).not.toMatch(/Fermat|Pollard/);
    expect(factorExercise.card?.links?.[0]?.href).toBe('https://eprint.iacr.org/2023/026');
  });
});
