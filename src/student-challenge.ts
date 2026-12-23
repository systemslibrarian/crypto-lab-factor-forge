import 'crypto-lab-hidden-bit/experiments/style.css';
import {
  mountStudentWorkspace,
  type StudentExercise,
  type StudentExerciseCard,
  type StudentWorkspace,
} from 'crypto-lab-hidden-bit/experiments';

import starter from '../python/starters/recover.py?raw';
import solution from '../python/solutions/weak_factor.py?raw';
import {
  CHALLENGE_BITS,
  CHALLENGE_GCD_BUDGET,
  CHALLENGE_SMOOTH_BOUND,
  createFactorRecoveryChallenge,
} from './challenge/factor-recovery';
import readingJson from './reading.json?raw';

interface ReadingRecord {
  readonly citation: string;
  readonly officialSource?: string;
  readonly catalogId?: string;
  readonly note: string;
}

/**
 * The card cites the deployed-key Fermat study, as it did when the list lived in
 * src/reading.ts: the citation and the Challenge part of the note come from
 * src/reading.json, the one place the Further reading list is kept.
 */
function withFermatReading(card: StudentExerciseCard): StudentExerciseCard {
  const records = JSON.parse(readingJson) as ReadingRecord[];
  const study = records.find((record) => record.catalogId === 'EP2023-0026');
  const marker = 'Challenge: ';
  const at = study?.note.indexOf(marker) ?? -1;
  if (!study?.officialSource || at < 0) throw new Error('src/reading.json is missing the Challenge note for EP2023-0026.');
  return {
    ...card,
    notes: [...(card.notes ?? []), `Read: ${study.citation} ${study.note.slice(at + marker.length)}`],
    links: [...(card.links ?? []), { href: study.officialSource, label: 'Böck (2023), official source (no DOI)' }],
  };
}

export const PYTHON_STARTER = starter;
export const PYTHON_WEAK_FACTOR = solution;

const exercise: StudentExercise<readonly [Uint8Array, Uint8Array]> = {
  id: 'factor-forge-weak-modulus-recovery',
  label: 'Recover both prime factors',
  description:
    'Choose Fermat search or Pollard p−1 from the declared weakness, then return the two prime factors of the fresh modulus.',
  inputHint:
    'Return a tuple of two equal-width byte strings in ascending order. Pad each unsigned big-endian factor to the byte width of N.',
  apiHint:
    'def recover(oracle) reads info() for decimal N, weakness, width and bounds; gcd(str(value)) returns a decimal-string gcd.',
  metric: {
    kind: 'recovery',
    explanation:
      'Recovery success is the fraction of fresh proved weak moduli for which two ascending probable primes multiply exactly to N. The reference method is exact under either generated setup; a blind factor pair has no useful chance at these widths.',
  },
  card: withFermatReading({
    construction:
      `Fresh ${CHALLENGE_BITS}-bit teaching semiprimes generated with either nearby primes or one ${CHALLENGE_SMOOTH_BOUND}-smooth p−1.`,
    game:
      'The weakness family and public modulus are disclosed. Recover both prime factors without access to the generator’s hidden pair.',
    budget:
      `${CHALLENGE_GCD_BUDGET} counted gcd calls and two public info calls. Local integer arithmetic is unrestricted inside the external time limit.`,
    predict:
      'Fermat search should recover every nearby-prime trial and Pollard p−1 should recover every smooth trial because the generator proves the matching condition before release.',
  }),
  starter: 'async function attack(_oracle) { return [new Uint8Array(), new Uint8Array()]; }',
  python: {
    starter,
    apiHint:
      'def recover(oracle) -> tuple[bytes, bytes] returns (smaller_factor, larger_factor), each padded to info()["factor_bytes"] unsigned big-endian bytes.',
  },
  worked: {
    source: 'async function attack(_oracle) { return [new Uint8Array(), new Uint8Array()]; }',
    pythonSource: solution,
    title: 'Dispatch on the proved structural weakness',
    prediction: 'Exact recovery on both generated families, within one gcd call for the p−1 branch.',
    explanation:
      'The solution searches upward from the integer square root when the primes are near, and builds the declared smooth exponent before one gcd when p−1 is smooth. It demonstrates two deliberate key-generation failures at toy size; it does not factor a general RSA modulus.',
  },
  createGame: () => createFactorRecoveryChallenge(),
};

export function mountFactorForgeChallenge(panel: HTMLElement): StudentWorkspace {
  panel.classList.add('student-workspace');
  return mountStudentWorkspace(panel, {
    exercises: [exercise],
    kind: 'Recover',
    level: 'Intermediate',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Recover both prime factors of a fresh weak modulus by choosing the method that matches its declared structure.',
    intro:
      'Not every composite falls for the same reason. Your program receives a freshly generated teaching modulus and the structural mistake made while choosing its primes. It selects the matching attack and measures whether the returned prime pair really reconstructs that modulus.',
    rules:
      `Each trial generates fresh probable primes, proves that the named bounded method succeeds and that an inappropriate bounded method fails, then exposes only N and the weakness family. Return two equal-width unsigned big-endian factors in ascending order. The checker independently tests both returned values for primality and exact multiplication; it never compares them with the generator’s retained pair. Invalid calls, malformed returns, exceptions and timeouts fail closed.`,
    runtimeHint:
      'Every trial receives a fresh Python namespace and modulus. Python runs in an isolated worker with an external deadline; a timeout terminates it and a later Run starts clean.',
    traceHint:
      'The transcript contains only public trial data and gcd values requested by your program. It never prints the generator’s hidden factors before scoring.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Identify which prime-generation condition is declared.',
        'Derive the matching Fermat or p−1 calculation.',
        'Return both prime factors at the required fixed width.',
        'Keep the conclusion scoped to proved weak teaching moduli.',
      ],
      handIn:
        'Submit your Python program, completed run identifier, successes and Wilson interval, plus one sentence naming the structural mistake each branch exploits.',
    },
    defaultTrials: 10,
    maxTrials: 20,
    pythonKit: {
      href: 'factor-forge-python-kit.zip',
      label: 'Download the Python kit',
    },
    exportFilename: 'factor-forge-prime-recovery.json',
  });
}
