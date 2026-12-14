import {
  createBudgetedGame,
  readBytes,
  type KitLogEntry,
  type StudentGame,
} from 'crypto-lab-hidden-bit/experiments';

import { bitLength, gcd } from '../factor/bigint';
import { millerRabin } from '../factor/primality';
import { DEFAULT_PARAMS } from '../factor/types';
import { generateWeakN } from '../gen/weak';

export type ChallengeWeakness = 'close-primes' | 'smooth-pminus1';

export const CHALLENGE_GCD_BUDGET = 4;
export const CHALLENGE_PUBLIC_LIMIT = 2;
export const CHALLENGE_BITS = 48;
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

const webPlatform: FactorChallengePlatform = {
  sample() {
    const weakness = randomWeakness();
    const generated = generateWeakN(weakness, {
      bits: CHALLENGE_BITS,
      params: DEFAULT_PARAMS,
      proofMs: 2_000,
    });
    return {
      n: generated.n,
      weakness,
      targetProved: generated.proof.targetedSucceeded,
      resistedProved: generated.proof.resisted.every(({ failed }) => failed),
    };
  },
};

function parseDecimal(raw: unknown, where: string): bigint {
  if (typeof raw !== 'string' || !/^(?:0|[1-9][0-9]*)$/.test(raw)) {
    throw new TypeError(`${where} expects one canonical non-negative decimal string.`);
  }
  return BigInt(raw);
}

function bytesToBigInt(value: Uint8Array): bigint {
  let out = 0n;
  for (const byte of value) out = (out << 8n) | BigInt(byte);
  return out;
}

function parseFactorPair(raw: unknown, width: number): readonly [Uint8Array, Uint8Array] {
  if (!Array.isArray(raw) || raw.length !== 2) {
    throw new TypeError('recover(oracle) must return tuple[bytes, bytes]: (smaller_factor, larger_factor).');
  }
  return [
    readBytes(raw[0], 'recover(oracle) smaller factor', { exact: width }),
    readBytes(raw[1], 'recover(oracle) larger factor', { exact: width }),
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
        run: (raw) => String(gcd(parseDecimal(raw, 'oracle.gcd'), n)),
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
        title: won ? 'Prime factors recovered' : 'Factor pair rejected',
        detail: won
          ? `The two returned probable primes are in ascending order and multiply exactly to this trial’s N. The program used ${operations} of ${CHALLENGE_GCD_BUDGET} counted gcd calls.`
          : !ascending
            ? 'Return two distinct factors in ascending order: smaller factor first.'
            : !multipliesBack
              ? 'The two returned values are not nontrivial factors whose product is exactly this trial’s N.'
              : 'Both returned values must pass the lab’s independent prime checks.',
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
