/** Tier A Challenge mutations. Every mutant builds, changes the production
 * artifact, fails its named owner, and is restored in an isolated copy. */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temporary = mkdtempSync(join(tmpdir(), 'factor-forge-challenge-mutations-'));
const sourceFile = 'src/challenge/factor-recovery.ts';
const testFile = 'src/challenge/factor-recovery.test.ts';
const original = readFileSync(join(root, sourceFile), 'utf8');

const verdictOwner = 'rejects wrong order, trivial/composite pairs, wrong widths and wrong schemas';
const proofOwner = 'refuses an invalid or unproved platform sample before exposing an oracle';
const budgetOwner = 'enforces canonical decimal gcd input and both call budgets';
const detailOwner = 'says what was wrong with each lost answer, and counts the gcd calls of a won one';
const freshOwner = 'draws both weaknesses, new primes and the stated size from the secure random source';
const owners = {
  'ascending-order condition omitted': verdictOwner,
  'multiply-back condition omitted': verdictOwner,
  'left primality condition omitted': verdictOwner,
  'right primality condition omitted': verdictOwner,
  'wrong product accepted': verdictOwner,
  'short first factor accepted': verdictOwner,
  'three-value result accepted': verdictOwner,
  'target-method proof omitted': proofOwner,
  'resistance proof omitted': proofOwner,
  'fifth gcd call allowed': 'pins the public method bounds and shared fixture widths',
  'leading-zero gcd input accepted': budgetOwner,
  'numbers above 255 accepted as bytes': verdictOwner,
  'third info call allowed': 'pins the public method bounds and shared fixture widths',
  'gcd computed with a wrong modulus': 'reproduces the independent close-primes gcd fixture',
  'win title shown for a loss': detailOwner,
  'composite factor explained as a wrong product': detailOwner,
  'gcd calls not counted in the result': detailOwner,
  'only one weakness ever drawn': freshOwner,
  'wrong weakness named': freshOwner,
};

const mutations = [
  ['ascending-order condition omitted', 'const won = ascending && multipliesBack && primeFactors;', 'const won = multipliesBack && primeFactors;'],
  ['multiply-back condition omitted', 'const won = ascending && multipliesBack && primeFactors;', 'const won = ascending && primeFactors;'],
  ['left primality condition omitted', 'const primeFactors = leftPrime.prime && rightPrime.prime;', 'const primeFactors = rightPrime.prime;'],
  ['right primality condition omitted', 'const primeFactors = leftPrime.prime && rightPrime.prime;', 'const primeFactors = leftPrime.prime;'],
  ['wrong product accepted', 'left * right === n;', 'true;'],
  [
    'short first factor accepted',
    'if (bytes.length !== width) throw',
    'if (bytes.length > width) throw',
  ],
  ['three-value result accepted', 'raw.length !== 2', 'raw.length < 2'],
  [
    'target-method proof omitted',
    'if (!sample.targetProved || !sample.resistedProved) {',
    'if (!sample.resistedProved) {',
  ],
  [
    'resistance proof omitted',
    'if (!sample.targetProved || !sample.resistedProved) {',
    'if (!sample.targetProved) {',
  ],
  ['fifth gcd call allowed', 'export const CHALLENGE_GCD_BUDGET = 4;', 'export const CHALLENGE_GCD_BUDGET = 5;'],
  [
    'leading-zero gcd input accepted',
    "!/^(?:0|[1-9][0-9]*)$/.test(raw)",
    "!/^[0-9]+$/.test(raw)",
  ],
  ['numbers above 255 accepted as bytes', 'item >= 0 && item <= 255', 'item >= 0'],
  ['third info call allowed', 'export const CHALLENGE_PUBLIC_LIMIT = 2;', 'export const CHALLENGE_PUBLIC_LIMIT = 3;'],
  ['gcd computed with a wrong modulus', 'gcd(parseDecimal(raw), n)', 'gcd(parseDecimal(raw), n + 1n)'],
  ['win title shown for a loss', 'title: won ? words.titles.won : words.titles.lost,', 'title: words.titles.won,'],
  ['composite factor explained as a wrong product', ': words.details.prime,', ': words.details.product,'],
  ['gcd calls not counted in the result', 'return log.filter(({ counted }) => counted).length;', 'return log.filter(({ counted }) => !counted).length;'],
  ['only one weakness ever drawn', '(choice[0] & 1) === 0', '(choice[0] & 0) === 0'],
  ['wrong weakness named', 'return { n, weakness, targetProved', "return { n, weakness: 'close-primes', targetProved"],
];

function run(command, args) {
  return spawnSync(command, args, {
    cwd: temporary,
    encoding: 'utf8',
    timeout: 600_000,
    maxBuffer: 32 * 1024 * 1024,
  });
}

function requirePass(command, args, label) {
  const result = run(command, args);
  if (result.error || result.status !== 0) throw new Error(`${label}\n${result.stdout}\n${result.stderr}`);
  return result;
}

function artifactHash() {
  const dist = join(temporary, 'dist');
  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory).sort()) {
      const path = join(directory, entry);
      if (statSync(path).isDirectory()) walk(path);
      else files.push(path);
    }
  };
  walk(dist);
  const hash = createHash('sha256');
  for (const file of files) {
    hash.update(relative(dist, file));
    hash.update(readFileSync(file));
  }
  return hash.digest('hex');
}

const build = () => {
  requirePass('npm', ['run', 'build'], 'production build failed');
  return artifactHash();
};
const test = () => run('npx', ['vitest', 'run', testFile]);
const restore = () => writeFileSync(join(temporary, sourceFile), original);
const skipped = new Set([
  '.git', 'node_modules', 'dist', 'coverage', 'test-results', 'playwright-report',
  'mutation-logs', '__pycache__',
]);
const evidence = {
  recordedAt: new Date().toISOString(),
  baselinePassed: false,
  baselineArtifactSha256: '',
  sourceSha256: createHash('sha256').update(original).digest('hex'),
  mutations: [],
  restored: false,
  restoredArtifactSha256: '',
  allKilled: false,
};

try {
  cpSync(root, temporary, {
    recursive: true,
    filter: (path) => !skipped.has(relative(root, path).split(/[\\/]/)[0]),
  });
  symlinkSync(join(root, 'node_modules'), join(temporary, 'node_modules'), 'dir');
  const baselineTest = test();
  if (baselineTest.status !== 0) throw new Error(`baseline focused test failed\n${baselineTest.stdout}\n${baselineTest.stderr}`);
  evidence.baselinePassed = true;
  evidence.baselineArtifactSha256 = build();
  for (const [name, before, after] of mutations) {
    restore();
    const current = readFileSync(join(temporary, sourceFile), 'utf8');
    if (current.split(before).length !== 2) throw new Error(`${name}: mutation anchor must occur exactly once`);
    writeFileSync(join(temporary, sourceFile), current.replace(before, after));
    const mutantArtifactSha256 = build();
    if (mutantArtifactSha256 === evidence.baselineArtifactSha256) {
      throw new Error(`${name}: production artifact did not change`);
    }
    const result = test();
    const output = (result.stdout + result.stderr).replace(/\x1b\[[0-9;]*m/g, '');
    const owner = owners[name];
    if (result.status === 0 || !output.includes(owner) || !/AssertionError|expected|promise rejected/.test(output)) {
      throw new Error(`${name}: named owner did not kill the mutant\n${output}`);
    }
    evidence.mutations.push({ name, owner, mutantArtifactSha256, killed: true });
    console.log(`KILLED: ${name} (${owner}).`);
  }
  restore();
  const restoredTest = test();
  evidence.restoredArtifactSha256 = build();
  evidence.restored = restoredTest.status === 0
    && evidence.restoredArtifactSha256 === evidence.baselineArtifactSha256
    && readFileSync(join(temporary, sourceFile), 'utf8') === original
    && readFileSync(join(root, sourceFile), 'utf8') === original;
  if (!evidence.restored) throw new Error('restoration did not return the exact source, artifact and passing test');
  evidence.allKilled = evidence.mutations.length === mutations.length;
  console.log(`All ${mutations.length} Challenge mutations were killed; exact artifact and focused tests restored.`);
  writeFileSync(join(root, 'mutation-evidence-challenge.json'), `${JSON.stringify(evidence, null, 2)}\n`);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
