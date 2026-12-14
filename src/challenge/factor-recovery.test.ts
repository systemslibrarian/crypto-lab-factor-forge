import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { isqrt, isqrtCeil } from '../factor/bigint';
import {
  CHALLENGE_GCD_BUDGET,
  CHALLENGE_PUBLIC_LIMIT,
  CHALLENGE_SMOOTH_BOUND,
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
    expect(() => game.parseResult([p])).toThrow(/tuple\[bytes, bytes\]/);
    expect(() => game.parseResult([p, q, p])).toThrow(/tuple\[bytes, bytes\]/);
    expect(() => game.parseResult([p.slice(1), q])).toThrow(/exactly 12 bytes/);
    expect(() => game.parseResult(['not bytes', q])).toThrow(/byte array/);
  });

  it('enforces canonical decimal gcd input and both call budgets', async () => {
    const fixture = fixtures[0]!;
    const game = createFactorRecoveryChallenge(platform(fixture));
    await expect(game.oracles.gcd('01')).rejects.toThrow(/canonical/);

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
});
