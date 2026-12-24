# Factor Forge

Classical integer factorization in the browser — trial division, Fermat, Pollard rho (Brent),
Pollard p−1, Williams p+1, Lenstra ECM and the quadratic sieve, run against a real BigInt `N`,
each one keyed to the structural weakness it exploits.

**Live demo:** https://systemslibrarian.github.io/crypto-lab-factor-forge/

---

## What It Is

There is no single "factoring algorithm". There is a family of them, and each one is waiting for a
different mistake:

| Method | Exploits | Cost tracks |
|---|---|---|
| Trial division | a factor small enough to divide by | the smallest factor |
| Fermat difference of squares | `p` and `q` close together | `\|p − q\|` |
| Pollard rho (Brent) | a birthday collision mod the unknown `p` | the smallest factor |
| Pollard p−1 | `p − 1` being B-smooth | the smoothness of `p − 1` |
| Williams p+1 | `p + 1` being B-smooth | the smoothness of `p + 1` |
| Lenstra ECM | *some* elliptic curve over `F_p` having smooth order | the smallest factor |
| Quadratic sieve | **nothing** about `p` or `q` — only `x² ≡ y² (mod N)` | the size of `N` |

One method needs many keys: the **Shared Primes** tab builds a low-entropy corpus
and runs batch GCD with product/remainder trees, plus an independent pairwise
comparison. The mistake is reused prime-generation seeds across keys, not a
small or unusually shaped single modulus.

The final **Challenge** tab runs student-written Python against fresh proved weak moduli. The
program chooses Fermat search or Pollard p−1 from the declared structure and returns two fixed-width
prime factors; the checker independently tests their order, primality and exact product without
consulting the generator's hidden pair. An always-visible Further reading section ties each exhibit
to the primary sources checked during the lab's accuracy review.

Every method here is a real implementation over native `BigInt`. Nothing is simulated, nothing is
approximated, and no result is displayed until an independent verifier has multiplied the claimed
factors back to `N` and put each through Miller–Rabin.

The point the lab exists to make: RSA key generation is not a list of arbitrary requirements. Each
rule closes exactly one of these doors. And **none of them does anything against Shor** — but the
reason has to be stated carefully, because the easy version of it is false.

Shor does not exploit "no structure": it exploits the multiplicative order of `a` modulo `N`, and
the whole algorithm is built on that. What it needs no part of is an *accidental* weakness in how
`p` and `q` were chosen. Most of the classical methods here wait for a property only *some* moduli
have — a small factor, a narrow `|p − q|`, a smooth `p ± 1` — and a key-generation rule can take
those off the board outright. The sieves are the exception, and the instructive one: the quadratic
sieve needs no accidental weakness either, which is precisely why the only rule that touches it is
"make `N` bigger". Shor sits with the sieves on that first distinction and alone on the second —
the period of `x ↦ aˣ mod N` is a property every modulus has, so there is nothing to generate your
way out of, and unlike the sieves the cost stays polynomial as `N` grows. Bigger primes buy you
more of Shor's own polynomial; they do not remove it. An individual randomized reduction can still
fail: choose a random coprime base, find its order `r`, and retry if `r` is odd or
`a^(r/2) ≡ -1 (mod N)`. Prime powers are detected and handled classically.

**Security model:** none. This is a teaching demo. It factors numbers small enough to finish in a
browser tab while you watch. The single-modulus methods use small teaching inputs;
Shared Primes also generates full-size moduli whose reused primes make GCD easy. **Not
production cryptography.**

### What it does NOT prove

- It does not break properly generated RSA. Factor N accepts at most 40 digits
  (~133 bits). Shared Primes accepts generated corpora with 256-, 512- or 1024-bit
  primes: those larger moduli fall only when their public keys share factors.
- The number field sieve is a **pointer, not an implementation**. Every NFS figure on the page is
  the standard `L_N[1/3, 1.923]` cost formula, labelled as a formula.
- There is no quantum simulation. The Shor row is a cost comparison and a link to
  [crypto-lab-shor](https://systemslibrarian.github.io/crypto-lab-shor/), not a computation.
- Miller–Rabin is probabilistic. Below 3.317 × 10²⁴ the base set used here is proven deterministic
  (Sorenson & Webster, *Math. Comp.* 86 (2017)) and the page says so; above it the page says the verdict
  rests on random bases.
- Timings are real `performance.now()` measurements of your browser on your machine. They are
  never extrapolated upward to a larger size.

### Provenance — every result is attributable

A number on this board is a claim, and a claim you cannot trace back to its inputs is an
anecdote. So:

- Every run is dispatched with an immutable **experiment context** — the `N`, every bound, the
  wall-clock cap, a 128-bit **seed**, and the build that produced it. The context comes back with
  the result, and a completion is admitted only if its context still describes the live
  experiment.
- **Copy permalink** puts the experiment in the URL. **Export run** writes a JSON record with the
  inputs, the seed, the measured counters, the verifier's own verdict, the browser, and the
  commit the page was built from.
- Changing `N` or any bound **cancels the work in flight** and says so, rather than letting a
  superseded search burn CPU for a result that can only be discarded.
- The seed reproduces the **search**. It reproduces the **outcome** only for a run that finished
  before its wall-clock cap — a capped run stops somewhere else on different hardware, and the
  export says which of the two it was rather than promising determinism it cannot deliver.

### The negative claim

> Obeying every key-generation rule this page teaches does not make `N` hard to factor — it only
> removes the methods that need a structure.

That sentence is not a disclaimer; it is a fixture. **Weak N Forge → "No structure at all"** builds
a modulus that satisfies all four rules, proves it by watching trial division, Fermat, p−1 and p+1
each give up, and then factors the same modulus with Pollard rho and ECM in milliseconds. Every
check on screen reports success and the modulus falls anyway. `e2e/claims.spec.ts` asserts all three
halves of that: the fixture is reachable, every rendered verdict in it reports success, and the
limitation is visible in that state.

---

## Exhibits

1. **Factor N** — paste or pick an `N`, see its shape (prime, even, perfect power, or a fair
   target), and run any method or race all seven. Each row reports whether it won, how long it took,
   and *why* — the structural property it found, computed from the recovered factor. A row that
   gives up says what it gave up on, because that is a result about `N`, not a bug.
2. **Parameters** — the bound `B` for p−1 and p+1, ECM's `B1`/`B2`/curve budget, the sieve's factor
   base and interval, and every step cap. These are the whole content of the methods they belong to;
   moving `B` and watching which primes it catches is the exercise. Changing any of them retires the
   board, because a verdict earned under a different bound is not a verdict about this one.
3. **More than two factors** — every method returns *one* split. Recurse it and watch the tree,
   with the method that produced each split named.
4. **Weak N Forge** — pick a weakness (small factor · close primes · smooth p−1 · smooth p+1 ·
   none) and get an `N` that has it. Nothing is returned until the targeted method has actually
   factored it and the others have actually failed.
5. **Trace** — step through a run. The `x_i` sequence and the gcd that pops for rho; the `a`-walk
   for Fermat; the curve counter, sigma, and the non-invertible denominator for ECM; the factor
   base, the smooth relations, the GF(2) matrix and the dependency for the sieve.
6. **The Ladder** — seven charts, each labelled with what that method actually depends on, across
   **five distinct axes**: trial division, Pollard rho and ECM share a chart indexed by the size of the *smallest factor*. The number of operations and the cost of an individual operation describe different things. In particular, arithmetic modulo a larger N costs more per ECM curve. Your own measured runs
   are plotted on the same axes, in the same units as the model. A separate chart indexes three methods by the size of `N` — the quadratic sieve, the number field sieve, and
   Shor.
7. **Shor & the RSA Rules** — which rule defends against which method, and the row where every
   answer is "No".
8. **Shared Primes** — generate a seeded low-entropy corpus, predict and measure
   collisions, inspect product/remainder trees, compare measured batch and naive
   times, and audit a victim with four bounded single-key searches. Recovery must
   pass the existing independent verifier; a compromised key is an alarm.
9. **Challenge** — write `recover(oracle) -> tuple[bytes, bytes]` in Python. Each game generates
   a fresh small modulus (47 to 56 bits) with nearby primes or a smooth `p − 1`, checks that the
   matching method works and that other bounded methods fail, and asks for two ascending unsigned
   big-endian factors padded to the byte width of `N`. At this size a general method such as
   Pollard rho also finishes in time, so a win shows that `N` was factored, not how; the panel
   says so. The page gives each game 4 seconds. The downloadable `python/` kit plays the same game
   with no third-party dependency, and runs the program in a separate process that sees only
   `info` and `gcd`.

---

## When to Use It

- **Do** use it to understand why RSA key generation says what it says, and why "just use a bigger
  key" is a real answer to the sieve and not to Shor.
- **Do** use it to see that ECM’s expected curve count depends chiefly on the smallest factor. Elapsed time also depends on the size of the modulus used in each curve computation.
- **Do NOT** use any of this code for cryptographic work. It is written to be read, not to be fast
  or constant-time, and the primality test is probabilistic by design.
- **Do NOT** read a timing here as evidence about a real key. Nothing on this page is extrapolated.

---

## What Can Go Wrong

- **Two devices boot with the same seed.** Reused primes let public moduli factor
  each other. Large factors and failed bounded searches do not prevent this.

- **A small prime survives key generation.** Trial division ends it. Under the default bound of
  100,000 this page finds any factor up to about 17 bits instantly.
- **`q` chosen as the next prime after `p`.** Fermat needs about `(p − q)² / (8·√N)` steps, so a
  gap of ten is a couple of steps. The pinned close-primes vector is a 96-bit `N` that falls in
  under a millisecond.
- **`p − 1` built from small primes.** Pollard p−1 walks straight in. Safe primes exist to stop
  exactly this.
- **A safe prime is not enough.** `p = 2q + 1` fixes `p − 1` and leaves `p + 1 = 2(q + 1)`
  arbitrary. The forge's "smooth p+1" target builds a modulus where p−1 fails and p+1 wins.
- **Every rule obeyed.** rho and ECM still factor it at these sizes. Only size defeats them.
- **A trivial `gcd` from the sieve.** About half of all GF(2) dependencies give `x ≡ ±y (mod N)` and
  a useless gcd. The page reports that as a retry and moves to the next dependency rather than
  hiding it.

---

## Real-World Usage

- **ECM** is the working tool for finding medium-sized factors of large numbers, and the reason
  the ECMNET/GMP-ECM record for a found factor sits in the 80-digit range even though the numbers
  it was found in were far larger.
- **Pollard p−1**, together with Williams p+1, is why RSA key-generation standards describe
  "primes with conditions". [FIPS 186-4](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.186-4.pdf)
  Appendix B.3.1 required a large prime factor (an *auxiliary prime*) in each of `p − 1`, `p + 1`,
  `q − 1` and `q + 1` only for 1024-bit moduli, and let 2048- and 3072-bit moduli use plain random
  probable or provable primes instead (Table B.2). Its stated reason (Appendix F.3) is that the
  auxiliary-prime sizes make ECM — "against which there is no protection beyond choosing large p
  and q" — a more effective attack than p−1, p+1 or cycling methods. FIPS 186-4 was
  [withdrawn on 3 February 2024](https://csrc.nist.gov/pubs/fips/186-4/final);
  [FIPS 186-5](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.186-5.pdf) (Appendix A.1.1,
  Table A.1) keeps the auxiliary-prime construction as one of two permitted methods for every
  modulus of 2048 bits or more, and requires it for none.
- **Fermat** is why "generate `q` near `p`" is a documented implementation bug rather than an
  optimisation — Hanno Böck documented Canon and Fuji Xerox printer keys generated by a Rambus
  module in 2021 scan data and certificates dated 2020–21; vendor advisories and fixes followed in
  2022. [Fermat Factorization in the Wild](https://eprint.iacr.org/2023/026) was published in 2023.
- **The quadratic sieve** factored RSA-129 in 1994; the **number field sieve** has held the records
  since, and its `L_N[1/3, 1.923]` cost is what current RSA key-size recommendations are derived
  from.

**Standards reviewed November 15, 2026:** the FIPS 186-4 and FIPS 186-5 statements above were
checked against NIST's published texts on that date.
On the same date the Sorenson–Webster citation was corrected from *Math. Comp.* **84** (2015)
to **86** (2017) 985–1003 (DOI 10.1090/mcom/3134); 2015 is the arXiv preprint 1509.00864.

### Research update — October 5, 2026

In their preprint [*CUDA-MPQS: A GPU-Resident Self-Initializing Quadratic Sieve, and the
Factorization of RSA-155*](https://arxiv.org/abs/2610.07126), Fabian Januszewski and Christoph
Heinrichs report factoring the **512-bit RSA-155** challenge using 64 NVIDIA H100 GPUs for
sieving and one H100 for the linear-algebra solve, totaling **700.6 GPU-hours**. The authors
report this as the largest integer factored by the quadratic sieve to their knowledge.

This is a **demonstrated result reported in a preprint**, not a new general factoring record:
RSA-155 was already factored by the number field sieve in 1999. It does not demonstrate a
break of modern RSA key sizes. These are external GPU measurements, not timings from this
browser lab, and they are not used to extrapolate its performance table or cost charts.

---

## Performance — measured, not projected

Measured in Chromium on the machine this lab was built on, against the production build served at
the deployed subpath. Your numbers will differ; the page shows its own.

| Method | Default budget | What it reached here |
|---|---|---|
| Trial division | primes ≤ 100,000 | factors up to ~17 bits, < 1 ms |
| Fermat | 200,000 `a`-steps | any gap with `(p−q)²/(8√N) < 200,000`; a 10⁸ gap on an 80-bit `N` in 0.4 ms |
| Pollard rho | 3,000,000 iterations | 44-bit factors in ~120 ms; fails at 48 bits |
| Pollard p−1 | `B1` = 10,000, stage 2 to 400,000 | largest prime of `p−1` up to ~17,000, in ~7 ms |
| Williams p+1 | `B1` = 10,000, 8 bases | largest prime of `p+1` up to ~6,000, in ~6 ms |
| Lenstra ECM | `B1` = 20,000, `B2` = 400,000, 60 curves | 48-bit factors in ~130 ms; expected curve count tracks the smallest factor, while per-curve arithmetic cost grows with `N` |
| Quadratic sieve | base bound 6,000, interval ±150,000 | `N` up to ~60 bits in ~70 ms; at 63 bits it reports too few relations and says so |

The page's input ceiling is 40 digits. That number is not a property of the mathematics — it is
where a browser tab stops finishing while you watch.

---

## How to Run Locally

```bash
npm install
npm run dev        # http://localhost:5173
```

---

## Build & Verify

```bash
npm test           # the unit suite (Vitest): BigInt core, primality, every
                   # algorithm, the generator, the verifier, and the run lifecycle
npm run build      # tsc --noEmit, then vite build
npm run test:claims  # the claims suite, on every configured browser project
npm run test:a11y  # axe-core WCAG 2.1 A/AA gate, including 320px
npm run test:challenge-mutations # 19 deliberate mistakes in the game
npm run test:corpus-mutations # concrete build/hash/assertion/restore checks
python3 -m unittest discover -s python/tests -v # offline kit: 22 tests (npm test runs them too)
```

Current rollout counts: 14 Vitest files / 184 tests, 224 production browser and claim tests across
Chromium desktop/mobile, Firefox and WebKit, four production-build accessibility drives, 22
standard-library Python-kit tests, and 19 killed Challenge mutations. The browser solution is
expected to recover 10/10 proved weak moduli; the trivial `(1, N)` control is expected to recover
0/10.

- **Unit tests** cover the BigInt core against naive reference implementations (Jacobi against a
  brute-force residue count, `primesBelow` against trial division, `modpow` against repeated
  multiplication), Miller–Rabin against a sieve for every `n < 5000` plus the Carmichael numbers and
  a strong pseudoprime to bases 2/3/5/7, and every algorithm against pinned vectors.
- **Corpus checks** compare product and remainder trees with direct arithmetic and
  batch GCD with all-pairs GCD on 200 seeded corpora. Local deterministic corpus
  pins record public moduli and recovered indices; no published batch-GCD KAT is
  claimed. Browser tests rederive every raw GCD, sharing relationship and recovered
  factor from public moduli using their own Euclid/Miller–Rabin implementation.
  Mutation checks include intermediate GCDs because the required pairwise fallback
  can otherwise hide an incorrect batch formula. The new negative fixture says
  exactly what happened: four bounded searches gave up, yet the corpus factored it.
- **Pinned vectors** (`src/factor/vectors.ts`) fix the sizes at build time and record which methods
  each one falls to and resists. Both halves are asserted, so a change that makes a method
  accidentally stronger or weaker fails the suite.
- **Claims** (`e2e/claims.spec.ts`) check the *page*, not the source: `p × q` is recomputed from the
  rendered verdict, Fermat's step count is re-derived independently as `(p+q)/2 − ⌈√N⌉`, the
  smoothness of `p − 1` is re-factored in the test, the ECM curve order is checked against Hasse's
  bound and against its own printed factorization, and the sieve's `x` and `y` are checked to
  satisfy `x² ≡ y² (mod N)` with `x ≢ ±y`.
- **Challenge and reading browser tests** (`e2e/challenge.spec.ts`, `e2e/reading.spec.ts`) exercise
  the real self-hosted Python runtime, recovery and negative controls, stale-result lifecycle,
  duplicate-run guard, runtime failure, exception, wrong schema, timeout recovery, code-only sharing,
  deep links, base-path assets, the pinned shared release and the visible DOI-checked reading order.
- **The verifier is isolated.** `src/verify/verify.ts` imports no algorithm module, and a test reads
  the file and asserts its import list to keep it that way — a bug in an algorithm must not also be
  the thing that blesses its own output.
- **The a11y gate** drives the real controls through the states the lab renders — including both
  input failure branches, the parameters disclosure out of range, a cancelled row, the
  negative-claim fixture and three hover states — and scans each one at 1280, 380 and 320 px, plus
  a forced-colours pass. It runs axe's WCAG 2.1 A/AA rules *and* its `incomplete` bucket, an
  arithmetic contrast walk over every text node, a non-text-contrast oracle ratcheted against an
  empty baseline, reflow, target size (SC 2.5.8), and chart-to-data association.
  What it does **not** do is activate controls by keyboard: it drives them with `click()`, and its
  only `activeElement` assertion is a helper's own probe. That blind spot is why a Level A focus
  failure lived on this page through a green gate, and it is why the keyboard and focus checks now
  live in `e2e/claims.spec.ts` instead.
- **Lifecycle tests** (`src/ui/state.test.ts`, `src/ui/runner.test.ts`) cover the parts that have
  nothing to do with mathematics and everything to do with truthfulness: batch cancellation,
  editing `N` or a bound mid-run, superseded progress messages, the queue, and the difference
  between a cancellation and a failure.

### Invariants the architecture embodies

| | |
|---|---|
| **I1** | Every reported factor is verified by `p·q = N` and by Miller–Rabin before it is shown. The verifier imports no algorithm module. |
| **I2** | "Why it worked" is computed, never asserted: `p−1` is factored and displayed, Fermat's `\|p−q\|` is measured, and ECM's curve order is counted over `F_p` post hoc by walking the Hasse interval. |
| **I3** | Timing is real `performance.now()`, shown with the size it was measured at, never extrapolated. |
| **I4** | The weak-`N` generator runs the targeted method and the methods that must fail before returning a candidate. |
| **I5** | A trivial `gcd` from a GF(2) dependency is reported as a retry, with a count, not hidden. |
| **I6** | A result may only be recorded against the experiment that produced it. A completion whose `N`, bounds or cap have changed is discarded and counted, never re-attributed. |
| **I7** | Cancellation cancels: nothing running or queued may publish a result afterwards, and a cancelled run says so rather than reverting to "not run yet". A failure is a distinct state from a cancellation. |
| **I8** | Every verdict is announced, not just painted. A run that finishes, gives up, is cancelled, errors, or is discarded says so through a live region — and progress deliberately does not, because narrating a million-iteration search is a flood, not a status message. |

---

## What was wrong, and what it cost

This lab was reviewed against a gold standard after its first release. Four defects are worth
recording, because each one was invisible to a green test suite:

- **The verifier certified a composite as prime.** `DETERMINISTIC_BASES` held the first *twelve*
  prime bases while `DETERMINISTIC_LIMIT` was the bound for the first *thirteen*. The smallest
  number that exposes it is ψ₁₂ = 318,665,857,834,031,151,167,461 — composite, a strong
  pseudoprime to all twelve, and below the stated bound. `millerRabin(ψ₁₂)` returned
  `{prime: true, deterministic: true}`: invariant I1 failing at the root, while claiming proof.
  Every ordinary input agreed under twelve bases and under thirteen, which is why nothing caught
  it. Both ψ values are now pinned in the tests.
- **A run could be attributed to the wrong `N`.** Results were verified against the live `state.n`
  at the moment the promise resolved, not against the `N` the run was given. Start Pollard rho on
  a 127-bit modulus, change `N` to 15, and the board reported "rho — GAVE UP: no collision in
  50,000,000 iterations" underneath `N` = 15. The verifier could not see it: it refutes a
  mismatched *product*, and a give-up has no product — so the one verdict class it could not
  check was the one this lab teaches with.
- **Cancel did not cancel.** It terminated the running worker; the loop then launched every
  remaining method. Measured: four rows published results after cancellation, including a PASS
  verdict twenty seconds later.
- **Williams p+1 attributed its wins to the wrong group.** `V_k(a,1)` lives in a group of order
  `p + 1` only when `a² − 4` is a quadratic non-residue mod `p`; otherwise it is Pollard's p−1 in
  disguise. Reporting `p + 1` unconditionally made the page print "p + 1 = 21998936388, whose
  largest prime factor is 55021 — under the bound 10,000", a sentence contradicted by its own two
  numbers. The Legendre symbol is now computed once `p` is known, and the evidence carries a
  `withinBound` flag so no renderer can assert a relation the numbers do not support.

## Accessibility

WCAG 2.1 Level AA, gated in CI and green — plus the WCAG 2.2 criteria that apply here
(2.4.11 Focus Not Obscured, 2.5.8 Target Size). Measured on the deployed build: no horizontal
scrolling at 320, 360, 390 or 414 px on any tab; pinch-zoom unblocked; every control at or above
the 24 x 24 target minimum except three footer links, which are inline in a sentence and take
that criterion's own exception.

Three real failures were found by audit *after* the first release and are fixed:

- **SC 2.4.3 Focus Order (Level A).** Every panel rebuilds its DOM from the store, so pressing
  Enter on a Run button destroyed that button and focus fell to `<body>` — a keyboard reader was
  thrown to the top of the document every time they ran anything. Restoring focus was not enough
  on its own: the replacement was `disabled`, and a disabled element cannot take focus, so every
  transient unavailable state now uses `aria-disabled` with a guard in the handler.
- **SC 2.4.11 Focus Not Obscured (AA).** The sticky top bar covered focused controls scrolled
  into view.
- **SC 4.1.3 Status Messages (AA).** A seven-run batch produced 8,508 DOM mutations inside the
  board and zero inside any live region. The verdict is the whole product of this page and it was
  delivered silently.

None of the three was visible to the automated gate, and the reason is worth stating: they are
properties of the *transition between* two renders, and axe only ever sees one render.

**What is not established.** No human screen-reader testing has been done — no VoiceOver, no
NVDA, no JAWS. Everything above is automated or measured. Automated tooling is generally reckoned
to catch a minority of real accessibility barriers, so a green gate is evidence, not proof.
Known and unfixed: the first control sits about 1.1 screens down on a 390 x 844 phone, and the
RSA-rules table scrolls horizontally inside its own region at 320 px.

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Factor N, Trace, The Ladder.** Carl Pomerance, “The Quadratic Sieve Factoring Algorithm,” Lecture Notes in Computer Science, 1985, pp. 169–182. [doi:10.1007/3-540-39757-4_17](https://doi.org/10.1007/3-540-39757-4_17). Factor N: The factor-base, smooth-relation and linear-dependency steps are the mechanism implemented by the quadratic-sieve lane. Trace: Follow the congruent-squares construction through relation collection and dependency solving. The Ladder: The quadratic-sieve analysis supplies the general-purpose method shown above ECM on the ladder.
- **Factor N, Trace, The Ladder.** H. W. Lenstra, “Factoring Integers with Elliptic Curves,” The Annals of Mathematics, vol. 126, no. 3, 1987, p. 649. [doi:10.2307/1971363](https://doi.org/10.2307/1971363). Factor N: The analysis separates the size of the least prime factor from the modular-arithmetic cost of each elliptic-curve attempt. Trace: Compare the curve-order smoothness condition with the trace’s measured curve attempts. The Ladder: The original analysis explains why ECM occupies a different size regime from general-purpose factoring.
- **Factor N, Trace.** John M. Pollard, “A Monte Carlo method for factorization,” BIT Numerical Mathematics, vol. 15, no. 3, 1975, pp. 331–334. [doi:10.1007/BF01933667](https://doi.org/10.1007/BF01933667). Factor N: The original Monte Carlo (rho) method of factoring. The rho row runs Brent’s variant of it: a walk whose values collide modulo the unknown prime p long before they collide modulo N, so its step count tracks the square root of p, not of N. Trace: The x_i sequence and the gcd that finally exposes p are that walk, step by step.
- **Weak N Forge, Challenge.** Hanno Böck, “Fermat’s factorization method works on RSA keys, sometimes,” IACR Cryptology ePrint Archive, Report 2023/026, 2023. [Official source (no DOI)](https://eprint.iacr.org/2023/026). Weak N Forge: The deployed-key study shows why primes generated too near one another can make Fermat search practical. Challenge: The close-prime branch measures the same nearby-factor condition while keeping the conclusion scoped to generated teaching moduli.
- **Weak N Forge, Challenge.** John M. Pollard, “Theorems on factorization and primality testing,” Mathematical Proceedings of the Cambridge Philosophical Society, vol. 76, no. 3, 1974, pp. 521–528. [doi:10.1017/S0305004100049252](https://doi.org/10.1017/S0305004100049252). Weak N Forge: Pollard’s estimates of the work needed to factor an integer or test it for primality, and the paper that describes the p−1 method: it finds a prime p of N when p − 1 has only small prime factors, the condition the forge’s smooth p−1 target builds in. Challenge: The p−1 branch builds the declared smooth exponent and takes one gcd, which is this method.
- **Weak N Forge, Shor & RSA Rules.** H. C. Williams, “A p + 1 Method of Factoring,” Mathematics of Computation, vol. 39, no. 159, 1982, pp. 225–234. [doi:10.1090/S0025-5718-1982-0658227-7](https://doi.org/10.1090/S0025-5718-1982-0658227-7). Weak N Forge: The p+1 method finds a prime p of N when p + 1 has only small prime factors, the counterpart of Pollard’s p−1 method; the forge’s smooth p+1 target builds such an N, one on which p−1 fails. Shor & RSA Rules: Why the rules ask for a large prime factor of p + 1 as well: a safe prime fixes p − 1 and leaves p + 1 open to this method.
- **Shor & RSA Rules.** P.W. Shor, “Algorithms for quantum computation: discrete logarithms and factoring,” Proceedings 35th Annual Symposium on Foundations of Computer Science, 1994, pp. 124–134. [doi:10.1109/SFCS.1994.365700](https://doi.org/10.1109/SFCS.1994.365700). Shor & RSA Rules: The factoring reduction is randomized order finding, including explicit failure cases that require another draw.
- **Shared Primes.** Nadia Heninger, Zakir Durumeric, Eric Wustrow and J. Alex Halderman, “Mining Your Ps and Qs: Detection of Widespread Weak Keys in Network Devices,” 21st USENIX Security Symposium, 2012, pp. 205–220. [Official source (no DOI)](https://www.usenix.org/conference/usenixsecurity12/technical-sessions/presentation/heninger). Shared Primes: The product/remainder-tree batch-GCD method and its separate duplicate-key handling ground the shared-prime exhibit.

<!-- END GENERATED FURTHER READING -->

The list lives in `src/reading.json`; `npm run reading:write` writes it here and on the page, and
`npm run reading:check` (run by `npm run build`) fails when either copy is stale. Each DOI was checked
against OpenAlex; `docs/doi-verification.json` holds one record per DOI.

## References

- Heninger, Durumeric, Wustrow & Halderman, [Mining Your Ps and Qs](https://factorable.net/weakkeys12.conference.pdf), USENIX Security 2012, §3.3, Algorithm 1.
- Lenstra et al., [Ron was wrong, Whit is right](https://eprint.iacr.org/2012/064), ePrint 2012/064.
- Bernstein, [How to find smooth parts of integers](https://nymity.ch/anomalous-tor-keys/bibliography/pdf/Bernstein04.pdf), draft dated 2004-05-10, Algorithm 2.1.
- Katz & Lindell, *Introduction to Modern Cryptography*, 3rd ed. (2021), §12.5.6 — the symmetric low-entropy seed model.

- Pollard, "Theorems on factorization and primality testing", *Proc. Cambridge Philos. Soc.* **76**
  (1974) 521–528. — p−1
- Pollard, "A Monte Carlo method for factorization", *BIT* **15** (1975) 331–334. — rho
- Brent, "An improved Monte Carlo factorization algorithm", *BIT* **20** (1980) 176–184.
- Williams, "A p+1 method of factoring", *Math. Comp.* **39** (1982) 225–234.
- Pomerance, "The quadratic sieve factoring algorithm", *EUROCRYPT 84*, LNCS 209, 169–182.
- H. W. Lenstra Jr., "Factoring integers with elliptic curves", *Annals of Mathematics* **126**
  (1987) 649–673.
- Montgomery, "Speeding the Pollard and elliptic curve methods of factorization", *Math. Comp.*
  **48** (1987) 243–264.
- Lenstra, Lenstra, Manasse & Pollard, "The number field sieve", in *The Development of the Number
  Field Sieve*, LNM 1554 (1993). — **pointer only; not implemented here**
- Sorenson & Webster, "Strong pseudoprimes to twelve prime bases", *Math. Comp.* **86** (2017)
  985–1003 (arXiv 1509.00864, 2015). — the deterministic Miller–Rabin base set

---

## Related Demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [Shor](https://systemslibrarian.github.io/crypto-lab-shor/)
- [Educational RSA](https://systemslibrarian.github.io/crypto-lab-rsa-educational/)
- [RSA Forge](https://systemslibrarian.github.io/crypto-lab-rsa-forge/)
- [Time-Lock Puzzle](https://systemslibrarian.github.io/crypto-lab-time-lock-puzzle/)
- [VDF](https://systemslibrarian.github.io/crypto-lab-vdf/)

<!-- END GENERATED RELATED DEMOS -->

---

*One of the browser demos in the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
