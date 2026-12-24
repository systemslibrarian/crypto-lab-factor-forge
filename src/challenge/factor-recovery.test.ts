import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { gcd as euclid, isqrt, isqrtCeil } from '../factor/bigint';
import { isProbablePrime } from '../factor/primality';
import {
  CHALLENGE_GCD_BUDGET,
  CHALLENGE_PUBLIC_LIMIT,
  CHALLENGE_SMOOTH_BOUND,
  CHALLENGE_WORDS,
  createFactorRecoveryChallenge,
  type ChallengeWeakness,
  type FactorChallengePlatform,
} from './factor-recovery';

interface Fixture {
  id: string;
  weakness: ChallengeWeakness;
  n: string;
  p: string;
  q: string;
  factor_bytes: number;
  gcd_input: string;
  gcd_output: string;
}

const fixtures = (JSON.parse(
  readFileSync(new URL('../../python/fixtures/oracle-fixtures.json', import.meta.url), 'utf8'),
) as { cases: Fixture[] }).cases;

function platform(fixture: Fixture): FactorChallengePlatform {
  return {
    sample: () => ({
      n: BigInt(fixture.n),
      weakness: fixture.weakness,
      targetProved: true,
      resistedProved: true,
    }),
  };
}

function toBytes(value: bigint, width: number): Uint8Array {
  const hex = value.toString(16).padStart(width * 2, '0');
  return Uint8Array.from(hex.match(/../g)!.map((byte) => Number.parseInt(byte, 16)));
}

function primesThrough(limit: number): number[] {
  const prime = Array.from({ length: limit + 1 }, () => true);
  prime[0] = prime[1] = false;
  for (let p = 2; p * p <= limit; p += 1) {
    if (prime[p]) for (let multiple = p * p; multiple <= limit; multiple += p) prime[multiple] = false;
  }
  return prime.flatMap((yes, value) => yes ? [value] : []);
}

function modpow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  let result = 1n;
  let value = base % modulus;
  for (let power = exponent; power > 0n; power >>= 1n) {
    if (power & 1n) result = result * value % modulus;
    value = value * value % modulus;
  }
  return result;
}

async function recoverFixture(fixture: Fixture): Promise<readonly [Uint8Array, Uint8Array]> {
  const game = createFactorRecoveryChallenge(platform(fixture));
  const info = await game.oracles.info(undefined) as {
    n: string;
    weakness: ChallengeWeakness;
    factor_bytes: number;
    smooth_bound: number;
  };
  const n = BigInt(info.n);
  let pair: readonly [bigint, bigint];
  if (info.weakness === 'close-primes') {
    let a = isqrtCeil(n);
    for (;;) {
      const square = a * a - n;
      const b = isqrt(square);
      if (b * b === square) {
        pair = [a - b, a + b];
        break;
      }
      a += 1n;
    }
  } else {
    let value = 2n;
    for (const prime of primesThrough(info.smooth_bound)) {
      let power = prime;
      while (power * prime <= info.smooth_bound) power *= prime;
      value = modpow(value, BigInt(power), n);
    }
    const factor = BigInt(await game.oracles.gcd(String(value - 1n)) as string);
    pair = factor < n / factor ? [factor, n / factor] : [n / factor, factor];
  }
  return [toBytes(pair[0], info.factor_bytes), toBytes(pair[1], info.factor_bytes)];
}

describe('Factor Forge prime-factor recovery Challenge contract', () => {
  it('pins the public method bounds and shared fixture widths', () => {
    expect(CHALLENGE_GCD_BUDGET).toBe(4);
    expect(CHALLENGE_PUBLIC_LIMIT).toBe(2);
    expect(CHALLENGE_SMOOTH_BOUND).toBe(10_000);
    expect(fixtures.map(({ factor_bytes }) => factor_bytes)).toEqual([12, 9]);
  });

  it.each(fixtures)('reproduces the independent $id gcd fixture', async (fixture) => {
    const game = createFactorRecoveryChallenge(platform(fixture));
    expect(await game.oracles.gcd(fixture.gcd_input)).toBe(fixture.gcd_output);
  });

  it.each(fixtures)('accepts the independently derived $id factor pair', async (fixture) => {
    const game = createFactorRecoveryChallenge(platform(fixture));
    const result = await game.finish(game.parseResult(await recoverFixture(fixture)));
    expect(result.won).toBe(true);
    expect(result.record).toMatchObject({
      weakness: fixture.weakness,
      ascending: true,
      multiplies_back: true,
      probable_primes: true,
      deterministic_prime_checks: true,
    });
  });

  it('rejects wrong order, trivial/composite pairs, wrong widths and wrong schemas', async () => {
    const fixture = fixtures[0]!;
    const width = fixture.factor_bytes;
    const p = toBytes(BigInt(fixture.p), width);
    const q = toBytes(BigInt(fixture.q), width);

    const reversed = createFactorRecoveryChallenge(platform(fixture));
    expect((await reversed.finish(reversed.parseResult([q, p]))).won).toBe(false);
    const trivial = createFactorRecoveryChallenge(platform(fixture));
    expect((await trivial.finish(trivial.parseResult([
      toBytes(1n, width),
      toBytes(BigInt(fixture.n), width),
    ]))).won).toBe(false);

    const wrongProduct = createFactorRecoveryChallenge(platform(fixture));
    expect((await wrongProduct.finish(wrongProduct.parseResult([
      toBytes(3n, width),
      toBytes(5n, width),
    ]))).won).toBe(false);

    const leftCompositePlatform: FactorChallengePlatform = {
      sample: () => ({ n: 1_515n, weakness: 'close-primes', targetProved: true, resistedProved: true }),
    };
    const leftComposite = createFactorRecoveryChallenge(leftCompositePlatform);
    expect((await leftComposite.finish(leftComposite.parseResult([
      toBytes(15n, 2),
      toBytes(101n, 2),
    ]))).won).toBe(false);

    const rightCompositePlatform: FactorChallengePlatform = {
      sample: () => ({ n: 1_155n, weakness: 'close-primes', targetProved: true, resistedProved: true }),
    };
    const rightComposite = createFactorRecoveryChallenge(rightCompositePlatform);
    expect((await rightComposite.finish(rightComposite.parseResult([
      toBytes(3n, 2),
      toBytes(385n, 2),
    ]))).won).toBe(false);

    const game = createFactorRecoveryChallenge(platform(fixture));
    expect(() => game.parseResult(p)).toThrow(CHALLENGE_WORDS.errors.answer_shape);
    expect(() => game.parseResult([p])).toThrow(/tuple\[bytes, bytes\]/);
    expect(() => game.parseResult([p, q, p])).toThrow(/tuple\[bytes, bytes\]/);
    expect(() => game.parseResult([p.slice(1), q])).toThrow(/exactly 12 bytes/);
    expect(() => game.parseResult([p, q.slice(1)])).toThrow(/larger factor .* exactly 12 bytes, but it has 11/);
    for (const bad of ['not bytes', 7, null, true, {}, [256], [-1], [0.5], ['1']]) {
      expect(() => game.parseResult([bad, q])).toThrow(/smaller factor .* must be bytes/);
      expect(() => game.parseResult([p, bad])).toThrow(/larger factor .* must be bytes/);
    }
    expect(game.parseResult([[...p], q])).toEqual([p, q]);
  });

  it('enforces canonical decimal gcd input and both call budgets', async () => {
    const fixture = fixtures[0]!;
    const game = createFactorRecoveryChallenge(platform(fixture));
    await expect(game.oracles.gcd('01')).rejects.toThrow(CHALLENGE_WORDS.errors.gcd_input);
    for (const bad of ['', '-1', '+1', ' 1', '1\n', '1.0', '0x10', '00', '١', 1, null, true, [], ['1'], new Uint8Array([49])]) {
      const fresh = createFactorRecoveryChallenge(platform(fixture));
      await expect(fresh.oracles.gcd(bad)).rejects.toThrow(CHALLENGE_WORDS.errors.gcd_input);
      await expect(fresh.oracles.gcd('1')).rejects.toThrow(CHALLENGE_WORDS.errors.shared_ended);
    }
    const zero = createFactorRecoveryChallenge(platform(fixture));
    expect(await zero.oracles.gcd('0')).toBe(fixture.n);
    expect(await zero.oracles.gcd('1')).toBe('1');

    const gcdGame = createFactorRecoveryChallenge(platform(fixture));
    for (let call = 0; call < CHALLENGE_GCD_BUDGET; call += 1) await gcdGame.oracles.gcd('1');
    await expect(gcdGame.oracles.gcd('1')).rejects.toThrow(/Over budget.*4/s);

    const publicGame = createFactorRecoveryChallenge(platform(fixture));
    await publicGame.oracles.info(undefined);
    await publicGame.oracles.info(undefined);
    await expect(publicGame.oracles.info(undefined)).rejects.toThrow(/at most 2/);
  });

  it('refuses an invalid or unproved platform sample before exposing an oracle', () => {
    expect(() => createFactorRecoveryChallenge({
      sample: () => ({ n: 12n, weakness: 'close-primes', targetProved: true, resistedProved: true }),
    })).toThrow(/invalid odd composite/);
    expect(() => createFactorRecoveryChallenge({
      sample: () => ({ n: 15n, weakness: 'close-primes', targetProved: false, resistedProved: true }),
    })).toThrow(/required method proof/);
    expect(() => createFactorRecoveryChallenge({
      sample: () => ({ n: 15n, weakness: 'close-primes', targetProved: true, resistedProved: false }),
    })).toThrow(/required method proof/);
  });

  it('gives only public values in info, and a fresh dict each time', async () => {
    const fixture = fixtures[1]!;
    const game = createFactorRecoveryChallenge(platform(fixture));
    expect(await game.oracles.info(undefined)).toEqual({
      n: fixture.n, weakness: 'smooth-pminus1', factor_bytes: 9, smooth_bound: 10_000, gcd_budget: 4,
    });
  });

  it('says what was wrong with each lost answer, and counts the gcd calls of a won one', async () => {
    const fixture = fixtures[0]!;
    const p = toBytes(BigInt(fixture.p), 12);
    const q = toBytes(BigInt(fixture.q), 12);
    const { titles, details } = CHALLENGE_WORDS;
    const lose = async (answer: unknown, sample = platform(fixture)): Promise<string> => {
      const game = createFactorRecoveryChallenge(sample);
      const outcome = await game.finish(game.parseResult(answer));
      expect(outcome).toMatchObject({ won: false, title: titles.lost });
      return outcome.detail;
    };
    expect(await lose([q, p])).toBe(details.order);
    expect(await lose([p, p])).toBe(details.order);
    expect(await lose([new Uint8Array(12), new Uint8Array(12)])).toBe(details.order);
    expect(await lose([toBytes(1n, 12), toBytes(BigInt(fixture.n), 12)])).toBe(details.product);
    expect(await lose([toBytes(3n, 12), toBytes(5n, 12)])).toBe(details.product);
    expect(await lose([toBytes(15n, 2), toBytes(101n, 2)], {
      sample: () => ({ n: 1_515n, weakness: 'close-primes', targetProved: true, resistedProved: true }),
    })).toBe(details.prime);

    const game = createFactorRecoveryChallenge(platform(fixture));
    for (let call = 0; call < CHALLENGE_GCD_BUDGET; call += 1) await game.oracles.gcd('1');
    const outcome = await game.finish(game.parseResult([p, q]));
    expect(outcome).toMatchObject({ won: true, title: titles.won, record: { gcd_calls: 4, gcd_budget: 4 } });
    expect(outcome.detail).toContain('used 4 of 4 oracle.gcd calls');
  });

  it('writes the same refusals as the shared runner for the limits that the kit repeats', async () => {
    const { errors } = CHALLENGE_WORDS;
    const game = createFactorRecoveryChallenge(platform(fixtures[0]!));
    for (let call = 0; call < CHALLENGE_GCD_BUDGET; call += 1) await game.oracles.gcd('1');
    // The call is counted before it is checked, so a fifth call is over budget even when it is malformed.
    await expect(game.oracles.gcd('01')).rejects.toThrow(errors.shared_over_budget.replace('{count}', '5'));
    await expect(game.oracles.info(undefined)).rejects.toThrow(errors.shared_ended);
    const info = createFactorRecoveryChallenge(platform(fixtures[0]!));
    await info.oracles.info(undefined);
    await info.oracles.info(undefined);
    await expect(info.oracles.info(undefined)).rejects.toThrow(errors.shared_info_limit);
  });
});

describe('fresh games', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('draws both weaknesses, new primes and the stated size from the secure random source', async () => {
    const secure = vi.spyOn(crypto, 'getRandomValues');
    const weak = vi.spyOn(Math, 'random');
    const seen = new Map<string, bigint[]>();
    for (let round = 0; round < 24; round += 1) {
      const game = createFactorRecoveryChallenge();
      const info = await game.oracles.info(undefined) as { n: string; weakness: string; factor_bytes: number };
      const n = BigInt(info.n);
      const bits = n.toString(2).length;
      expect(bits).toBeGreaterThanOrEqual(47);
      expect(bits).toBeLessThanOrEqual(56);
      expect(info.factor_bytes).toBe(Math.ceil(bits / 8));
      seen.set(info.weakness, [...(seen.get(info.weakness) ?? []), n]);
    }
    // A fair choice shows only one weakness in 24 games with probability 2^-23.
    expect([...seen.keys()].sort()).toEqual(['close-primes', 'smooth-pminus1']);
    const all = [...seen.values()].flat();
    // Close primes of 24 bits give only tens of thousands of different N, so two equal ones are possible.
    expect(new Set(all).size).toBeGreaterThanOrEqual(22);
    for (const n of seen.get('close-primes')!) {
      // Fermat's search finds the primes at its first try, and the second prime is the next one.
      const a = isqrtCeil(n);
      const b = isqrt(a * a - n);
      expect(b * b).toBe(a * a - n);
      expect(isProbablePrime(a - b) && isProbablePrime(a + b)).toBe(true);
      for (let between = a - b + 2n; between < a + b; between += 2n) expect(isProbablePrime(between)).toBe(false);
    }
    for (const n of seen.get('smooth-pminus1')!) {
      let value = 2n;
      for (const prime of primesThrough(CHALLENGE_SMOOTH_BOUND)) {
        let power = prime;
        while (power * prime <= CHALLENGE_SMOOTH_BOUND) power *= prime;
        value = modpow(value, BigInt(power), n);
      }
      const p = euclid(value - 1n, n);
      expect(p > 1n && p < n && isProbablePrime(p)).toBe(true);
      let rest = p - 1n;
      for (const prime of primesThrough(500)) while (rest % BigInt(prime) === 0n) rest /= BigInt(prime);
      expect(rest).toBe(1n);
      expect(isProbablePrime(n / p) && isProbablePrime((n / p - 1n) / 2n)).toBe(true);
    }
    expect(secure).toHaveBeenCalled();
    expect(weak).not.toHaveBeenCalled();
  }, 60_000);
});
