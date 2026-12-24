# Factor Forge Challenge: the Python kit

The same game as the Challenge on the Factor Forge page, on your own computer.
You need Python 3.10 or newer and nothing else.

## Start here

```sh
python3 run_game.py --solution starters/recover.py                  # the starter: it finds nothing yet
python3 run_game.py --solution solutions/weak_factor.py --trials 20 # the worked attack
python3 -m unittest discover -s tests                               # the kit's own tests
```

Run these commands in this folder. Write your program in a new file, for example
`my_attack.py`, and run `python3 run_game.py --solution my_attack.py`. A run plays
1 to 20 games, and 10 when you do not say.

## The game

N is the product of two primes, p and q, and one mistake was made when they were
chosen. Every game has new primes and one of two weaknesses, chosen at random:

- `close-primes`: p has 24 bits, and q is the next prime after p;
- `smooth-pminus1`: every prime factor of p − 1 is at most 500. The other prime q is
  a safe 24-bit prime: (q − 1) / 2 is prime too.

N has 47 to 56 bits. That is very small, because this is a classroom game. Before a
game starts, the kit checks that the method for this weakness works and that the
method for the other weakness does not.

- Write `def recover(oracle) -> tuple[bytes, bytes]:`.
- `oracle.info()` returns a dict: `n` (N as decimal text), `weakness`,
  `factor_bytes` (the byte width of N), `smooth_bound` (10000) and `gcd_budget` (4).
  It is free, at most twice per game.
- `oracle.gcd(str(x))` returns gcd(x, N) as decimal text. You have 4 calls per game.
  What your program computes by itself is not counted, also with `math.gcd`.
- Return `(smaller_factor, larger_factor)`. Each factor is a byte string, most
  significant byte first, padded to `factor_bytes` bytes.

## How a game is won

You win when both numbers are prime, the smaller one comes first, and their product
is N. The game checks your numbers with N alone; it does not compare them with
stored primes. The worked attack is expected to win every game.

A win shows that you factored N, not how. N is so small that a general method, such
as Pollard rho or trial division, can also finish in time. Real RSA moduli have 2048
bits or more, far too large for any general method on today's computers.

These end the game and the whole batch as an error, never as a win or a loss, even
when your program catches the error:

- `gcd` with anything other than a whole number, 0 or more, written as text without
  leading zeros, or a fifth call to `gcd`;
- a third call to `info`;
- an answer that is not two byte strings, or a byte string with the wrong length;
- a game that takes longer than 4 seconds, or a program that raises an error.

Before you run, predict: which method fits which weakness, and about how many steps
does each one need?

## What is in the kit

- `starters/recover.py`: the page's starter. It prints N and its weakness and returns
  zeros. Start from it.
- `solutions/weak_factor.py`: the page's worked attack. Try the Challenge yourself
  before you open it.
- `run_game.py`: plays fresh games and counts the wins. As on the page, your program
  runs in a separate Python process. It gets an `oracle` with `info` and `gcd` and
  nothing else; the game stays in the `run_game.py` process.
- `oracle.py`: the game itself, with primes from Python's `secrets` module.
- `labkit/helpers.py`: the helpers that the page gives every program
  (`hex`, `xor`, `blocks`, `concat`, `equal`, `complement`, `fill`).
- `fixtures/messages.json`: the words of every result and refusal. The page reads
  the same file.
- `fixtures/oracle-fixtures.json`: two fixed moduli with known primes. The page's
  tests and the kit's tests both use them.
- `tests/test_kit.py`: the kit's tests.
