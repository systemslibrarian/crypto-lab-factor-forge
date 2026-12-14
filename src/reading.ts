import {
  renderReadingSection,
  withReadingNotes,
  type ReadingData,
  type StudentExerciseCard,
} from 'crypto-lab-hidden-bit/experiments';

/** Relevant sections were read from the Master Catalog copies before these
 * notes were written. DOI metadata was verified on 13 December 2026. */
export const READING_DATA = {
  papers: {
    qs: {
      doi: '10.1007/3-540-39757-4_17',
      cite: 'Carl Pomerance, “The Quadratic Sieve Factoring Algorithm,” Lecture Notes in Computer Science, 1985, pp. 169–182',
      short: 'Pomerance (1985)',
      library: 'CL17214',
      checkedUtc: '2026-12-13',
    },
    ecm: {
      doi: '10.2307/1971363',
      cite: 'H. W. Lenstra, “Factoring Integers with Elliptic Curves,” The Annals of Mathematics, vol. 126, no. 3, 1987, p. 649',
      short: 'Lenstra (1987)',
      library: 'CL18626',
      checkedUtc: '2026-12-13',
    },
    weakKeys: {
      url: 'https://www.usenix.org/conference/usenixsecurity12/technical-sessions/presentation/heninger',
      cite: 'Nadia Heninger, Zakir Durumeric, Eric Wustrow and J. Alex Halderman, “Mining Your Ps and Qs: Detection of Widespread Weak Keys in Network Devices,” 21st USENIX Security Symposium, 2012, pp. 205–220',
      short: 'Heninger et al. (2012)',
      library: 'CL21358',
      checkedUtc: '2026-12-13',
    },
    fermat: {
      url: 'https://eprint.iacr.org/2023/026',
      cite: 'Hanno Böck, “Fermat’s factorization method works on RSA keys, sometimes,” IACR Cryptology ePrint Archive, Report 2023/026, 2023',
      short: 'Böck (2023)',
      library: 'EP2023-0026',
      checkedUtc: '2026-12-13',
    },
    shor: {
      doi: '10.1109/SFCS.1994.365700',
      cite: 'P.W. Shor, “Algorithms for quantum computation: discrete logarithms and factoring,” Proceedings 35th Annual Symposium on Foundations of Computer Science, 1994, pp. 124–134',
      short: 'Shor (1994)',
      library: 'CL18223',
      checkedUtc: '2026-12-13',
    },
  },
  exhibits: {
    race: [
      { paper: 'qs', why: 'The factor-base, smooth-relation and linear-dependency steps are the mechanism implemented by the quadratic-sieve lane.' },
      { paper: 'ecm', why: 'The analysis separates the size of the least prime factor from the modular-arithmetic cost of each elliptic-curve attempt.' },
    ],
    forge: [
      { paper: 'fermat', why: 'The deployed-key study shows why primes generated too near one another can make Fermat search practical.' },
    ],
    trace: [
      { paper: 'qs', why: 'Follow the congruent-squares construction through relation collection and dependency solving.' },
      { paper: 'ecm', why: 'Compare the curve-order smoothness condition with the trace’s measured curve attempts.' },
    ],
    ladder: [
      { paper: 'ecm', why: 'The original analysis explains why ECM occupies a different size regime from general-purpose factoring.' },
      { paper: 'qs', why: 'The quadratic-sieve analysis supplies the general-purpose method shown above ECM on the ladder.' },
    ],
    shor: [
      { paper: 'shor', why: 'The factoring reduction is randomized order finding, including explicit failure cases that require another draw.' },
    ],
    corpus: [
      { paper: 'weakKeys', why: 'The product/remainder-tree batch-GCD method and its separate duplicate-key handling ground the shared-prime exhibit.' },
    ],
    challenge: [
      { paper: 'fermat', why: 'The close-prime branch measures the same nearby-factor condition while keeping the conclusion scoped to generated teaching moduli.' },
    ],
  },
  labels: {
    race: 'Factor N',
    forge: 'Weak N Forge',
    trace: 'Trace',
    ladder: 'The Ladder',
    shor: 'Shor & RSA Rules',
    corpus: 'Shared Primes',
    challenge: 'Challenge',
  },
} as const satisfies ReadingData;

export function withReading(id: string, card: StudentExerciseCard): StudentExerciseCard {
  return withReadingNotes(READING_DATA, id, card);
}

export function readingSectionMarkup(): string {
  return renderReadingSection(READING_DATA, {
    exhibitOrder: ['race', 'forge', 'trace', 'ladder', 'shor', 'corpus', 'challenge'],
  });
}
