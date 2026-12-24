import {
  createBudgetedGame,
  type KitLogEntry,
  type StudentGame,
} from 'crypto-lab-hidden-bit/experiments';

import words from '../../python/fixtures/messages.json';
import { bitLength, gcd, isqrtCeil, primesBelow, randomInRange } from '../factor/bigint';
import { isProbablePrime, millerRabin, nextPrime, randomPrime } from '../factor/primality';
import { REGISTRY } from '../factor/registry';
import { DEFAULT_PARAMS } from '../factor/types';
import { verifyFactorization } from '../verify/verify';

export type ChallengeWeakness = 'close-primes' | 'smooth-pminus1';

export const CHALLENGE_GCD_BUDGET = 4;
export const CHALLENGE_PUBLIC_LIMIT = 2;
/** Two 256-bit primes. A small N would fall to a general method (Pollard rho, say) without the weakness. */
export const CHALLENGE_BITS = 512;
const LARGEST_BUILT_IN = 500;
/** The words the student sees. The Python kit reads the same file. */
export const CHALLENGE_WORDS = words;
export const CHALLENGE_SMOOTH_BOUND = DEFAULT_PARAMS.smoothBound;

export interface FactorChallengeSample {
  readonly n: bigint;
  readonly weakness: ChallengeWeakness;
  readonly targetProved: boolean;
  readonly resistedProved: boolean;
}

export interface FactorChallengePlatform {
  sample(): FactorChallengeSample;
}

function randomWeakness(): ChallengeWeakness {
  const choice = new Uint8Array(1);
  crypto.getRandomValues(choice);
  return (choice[0] & 1) === 0 ? 'close-primes' : 'smooth-pminus1';
}

/**
 * A prime p of exactly `bits` bits where p - 1 divides the product of all prime powers up to the
 * smooth bound, so the p-1 method always reaches it. The primes in p - 1 are at most LARGEST_BUILT_IN.
 */
function reachablePrime(bits: number): bigint {
  const pool = primesBelow(LARGEST_BUILT_IN + 1);
  for (;;) {
    let product = 2n;
    const powers = new Map<number, number>([[2, 2]]);
    while (bitLength(product) < bits) {
      const prime = pool[Number(randomInRange(0n, BigInt(pool.length - 1)))]!;
      const power = (powers.get(prime) ?? 1) * prime;
      if (power > CHALLENGE_SMOOTH_BOUND) continue;
      powers.set(prime, power);
      product *= BigInt(prime);
    }
    if (bitLength(product) === bits && isProbablePrime(product + 1n)) return product + 1n;
  }
}

function freshPrimes(weakness: ChallengeWeakness): readonly [bigint, bigint] {
  const half = CHALLENGE_BITS / 2;
  if (weakness === 'close-primes') {
    const p = randomPrime(half);
    return [p, nextPrime(p + 2n)];
  }
  return [reachablePrime(half), randomPrime(half)];
}

/** The lab's own method finds two verified prime factors of n. */
function factors(method: 'fermat' | 'pminus1', n: bigint): boolean {
  const found = REGISTRY[method](n, DEFAULT_PARAMS, { maxMs: 2_000 });
  return verifyFactorization({ n, p: found.p, q: found.q }).fullyFactored;
}

const webPlatform: FactorChallengePlatform = {
  sample() {
    const weakness = randomWeakness();
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const [p, q] = freshPrimes(weakness);
      const n = p * q;
      const close = weakness === 'close-primes';
      const targetProved = factors(close ? 'fermat' : 'pminus1', n);
      // The exact length of Fermat's walk stands in for walking it, as in src/gen/weak.ts.
      const resistedProved = close
        ? !factors('pminus1', n)
        : (p + q) / 2n - isqrtCeil(n) > BigInt(DEFAULT_PARAMS.fermatSteps);
      if (targetProved && resistedProved) return { n, weakness, targetProved, resistedProved };
    }
    throw new Error('The page could not make a modulus with a proved weakness. Run again.');
  },
};

function parseDecimal(raw: unknown): bigint {
  if (typeof raw !== 'string' || !/^(?:0|[1-9][0-9]*)$/.test(raw)) {
    throw new TypeError(words.errors.gcd_input);
  }
  return BigInt(raw);
}

function bytesToBigInt(value: Uint8Array): bigint {
  let out = 0n;
  for (const byte of value) out = (out << 8n) | BigInt(byte);
  return out;
}

function parseFactor(raw: unknown, which: 'smaller' | 'larger', width: number): Uint8Array {
  const fill = (text: string, count = 0): string =>
    text.replaceAll('{which}', which).replaceAll('{width}', String(width)).replaceAll('{count}', String(count));
  const isBytes = raw instanceof Uint8Array || (Array.isArray(raw)
    && raw.every((item: unknown) => typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 255));
  if (!isBytes) throw new TypeError(fill(words.errors.answer_type));
  const bytes = Uint8Array.from(raw as ArrayLike<number>);
  if (bytes.length !== width) throw new TypeError(fill(words.errors.answer_length, bytes.length));
  return bytes;
}

function parseFactorPair(raw: unknown, width: number): readonly [Uint8Array, Uint8Array] {
  if (!Array.isArray(raw) || raw.length !== 2) {
    throw new TypeError(words.errors.answer_shape);
  }
  return [
    parseFactor(raw[0], 'smaller', width),
    parseFactor(raw[1], 'larger', width),
  ];
}

function countedOperations(log: readonly KitLogEntry[]): number {
  return log.filter(({ counted }) => counted).length;
}

/**
 * Recover both prime factors of a freshly generated weak teaching modulus.
 * The checker deliberately verifies only the returned values: it never compares
 * them with the factors retained by the weak-N generator.
 */
export function createFactorRecoveryChallenge(
  platform: FactorChallengePlatform = webPlatform,
): StudentGame<readonly [Uint8Array, Uint8Array]> {
  const sample = platform.sample();
  if (sample.n < 15n || (sample.n & 1n) === 0n) {
    throw new Error('Factor Challenge platform returned an invalid odd composite candidate.');
  }
  if (!sample.targetProved || !sample.resistedProved) {
    throw new Error('Factor Challenge platform returned a modulus without the required method proof.');
  }

  const n = sample.n;
  const width = Math.ceil(bitLength(n) / 8);

  return createBudgetedGame({
    budget: CHALLENGE_GCD_BUDGET,
    publicLimit: CHALLENGE_PUBLIC_LIMIT,
    methods: {
      info: {
        counted: false,
        run: () => ({
          n: String(n),
          weakness: sample.weakness,
          factor_bytes: width,
          smooth_bound: CHALLENGE_SMOOTH_BOUND,
          gcd_budget: CHALLENGE_GCD_BUDGET,
        }),
      },
      gcd: {
        counted: true,
        run: (raw) => String(gcd(parseDecimal(raw), n)),
      },
    },
    parseResult: (raw) => parseFactorPair(raw, width),
    judge(answer, log) {
      const left = bytesToBigInt(answer[0]);
      const right = bytesToBigInt(answer[1]);
      const ascending = left < right;
      const nontrivial = left > 1n && right < n;
      const multipliesBack = nontrivial && left * right === n;
      const leftPrime = nontrivial ? millerRabin(left) : { prime: false, deterministic: true, bases: 0 };
      const rightPrime = nontrivial ? millerRabin(right) : { prime: false, deterministic: true, bases: 0 };
      const primeFactors = leftPrime.prime && rightPrime.prime;
      const won = ascending && multipliesBack && primeFactors;
      const operations = countedOperations(log);

      return {
        won,
        title: won ? words.titles.won : words.titles.lost,
        detail: won
          ? words.details.won.replace('{used}', String(operations)).replace('{budget}', String(CHALLENGE_GCD_BUDGET))
          : !ascending
            ? words.details.order
            : !multipliesBack
              ? words.details.product
              : words.details.prime,
        record: {
          weakness: sample.weakness,
          factor_bytes: width,
          ascending,
          multiplies_back: multipliesBack,
          probable_primes: primeFactors,
          deterministic_prime_checks: leftPrime.deterministic && rightPrime.deterministic,
          gcd_calls: operations,
          gcd_budget: CHALLENGE_GCD_BUDGET,
        },
      };
    },
  });
}
