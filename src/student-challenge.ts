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
  CHALLENGE_GCD_BUDGET,
  CHALLENGE_PUBLIC_LIMIT,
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

/** The shared quick reference says that recover returns bytes. Here it returns two byte strings. */
export const QUICK_REFERENCE =
  'In this lab, <code>recover(oracle)</code> returns two byte strings: <code>return smaller.to_bytes(width, "big"), larger.to_bytes(width, "big")</code>, where <code>width</code> is <code>factor_bytes</code> from <code>oracle.info()</code>.';

export const factorExercise: StudentExercise<readonly [Uint8Array, Uint8Array]> = {
  id: 'factor-forge-weak-modulus-recovery',
  label: 'Recover both prime factors',
  description:
    'N is the product of two primes, and one mistake was made when they were chosen. Pick the method that fits the mistake, Fermat’s search or Pollard p−1, and find both primes.',
  inputHint:
    'Return (smaller_factor, larger_factor). Each factor is a byte string, most significant byte first, padded to factor_bytes bytes.',
  apiHint:
    'oracle.info() returns a dict with n (N as decimal text), weakness, factor_bytes, smooth_bound and gcd_budget. oracle.gcd(str(x)) returns gcd(x, N) as decimal text.',
  metric: {
    kind: 'recovery',
    explanation:
      'Success rate: the share of fresh games in which your program returned two primes, the smaller one first, whose product is N. The worked solution is expected to win every game. Guessing two primes at random almost never wins.',
  },
  card: withFermatReading({
    construction:
      `N = p × q, with two fresh random primes in every game. Each prime has 256 bits, so N has about 512 bits (154 or 155 digits). With “close-primes”, q is the next prime after p. With “smooth-pminus1”, every prime factor of p − 1 is at most 500, and q is a random prime.`,
    game:
      'You get N and the name of its weakness, chosen at random. Return the two prime factors.',
    budget:
      `${CHALLENGE_GCD_BUDGET} calls to oracle.gcd per game. info() is free, at most ${CHALLENGE_PUBLIC_LIMIT} times. What your program computes by itself is not counted, also with Python’s own math.gcd, but a game may take at most 4 seconds.`,
    predict:
      'Which method fits “close-primes”, and which fits “smooth-pminus1”? About how many steps will each one need, and how many games will your program win?',
  }),
  starter: 'async function attack(_oracle) { return [new Uint8Array(), new Uint8Array()]; }',
  python: {
    starter,
    apiHint:
      `def recover(oracle) -> tuple[bytes, bytes]. oracle.info() gives n (as text), weakness, factor_bytes, smooth_bound (${CHALLENGE_SMOOTH_BOUND}) and gcd_budget. oracle.gcd(str(x)) gives gcd(x, n) as text. For square roots use math.isqrt: math.sqrt is not exact for numbers this large.`,
  },
  worked: {
    source: 'async function attack(_oracle) { return [new Uint8Array(), new Uint8Array()]; }',
    pythonSource: solution,
    title: 'One method for each weakness',
    prediction: 'It wins every game: with no oracle.gcd call for close-primes, and one for smooth-pminus1.',
    explanation:
      `Close primes: N = a² − b² = (a − b)(a + b), where a is the middle between the two primes. When the primes are close, a is just above the square root of N, so the search finds it at its first try. Smooth p − 1: the solution raises 2 to the power M, the product of all prime powers up to ${CHALLENGE_SMOOTH_BOUND.toLocaleString('en-US')}. p − 1 has only small prime factors, so it divides M. Then 2^M is 1 modulo p, and gcd(2^M − 1, N) is p. It is not N, because the random q − 1 has a large prime factor. Both are mistakes in choosing primes. This does not show that a well-made RSA modulus is easy to factor.`,
  },
  createGame: () => createFactorRecoveryChallenge(),
};

export function mountFactorForgeChallenge(panel: HTMLElement): StudentWorkspace {
  panel.classList.add('student-workspace');
  return mountStudentWorkspace(panel, {
    exercises: [factorExercise],
    kind: 'Recover',
    level: 'Intermediate',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Find both prime factors of a weak modulus N with the method that fits its weakness.',
    intro:
      'An RSA modulus is safe only when its two primes are chosen well. In every game, someone chose them badly: they are too close together, or p − 1 has only small prime factors. Your program learns N and which mistake was made, and must find both primes.',
    rules:
      `Before a game starts, the page checks N: the lab’s own method for this weakness factors it, and the method for the other weakness does not, within its step limit. You win if both numbers you return are prime, the smaller one comes first, and their product is N. N is too large for a general method such as trial division or Pollard rho to finish in time, so your program has to use the weakness. If your program breaks a rule (a wrong call, a wrong return type, more than ${CHALLENGE_GCD_BUDGET} gcd calls, an error or more than 4 seconds), the game ends as an error, never as a win.`,
    runtimeHint:
      'Every game starts your program again, with a new N. Python runs in a closed part of the page with no access to the game. If a game takes more than 4 seconds, Python is stopped, and the next Run starts it again.',
    traceHint:
      'This list shows every oracle call of the last game: info() with N and its weakness, and each gcd call with its result.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Run the starter once and read what info() gives you.',
        'Predict: which method fits which weakness, and about how many steps does each one need?',
        'Write one branch for close-primes and one for smooth-pminus1.',
        'Run 10 games and compare the success rate with your prediction.',
        'Swap the two methods on purpose. What happens, and why?',
      ],
      handIn:
        'Hand in your program, the file that Export experiment JSON saves, and one sentence for each weakness: what was the mistake, and how does your method use it?',
    },
    defaultTrials: 10,
    maxTrials: 20,
    pythonKit: {
      href: 'factor-forge-python-kit.zip',
      label: 'Download the Python kit',
    },
    exportFilename: 'factor-forge-prime-recovery.json',
    onMount: (mounted) => {
      // The starter prints N. The printed-text box and its section share one name, which axe
      // reports as two landmarks with the same name; the box gets a name of its own.
      const printed = mounted.querySelector('#student-output');
      printed?.removeAttribute('aria-labelledby');
      printed?.setAttribute('aria-label', 'Printed text of the last game');
      for (const item of mounted.querySelectorAll('#student-python-reference li')) {
        const text = item.textContent ?? '';
        if (text.includes('recover returns bytes')) item.innerHTML = QUICK_REFERENCE;
        else if (text.includes('byte format on the card')) item.remove();
      }
    },
  });
}
