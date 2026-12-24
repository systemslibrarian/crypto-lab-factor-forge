"""The weak-modulus game of the Factor Forge Challenge, for your own computer.

Every game makes a new RSA-style modulus N = p * q with one mistake built in:

- close-primes: q is the next prime after p;
- smooth-pminus1: every prime factor of p - 1 is at most 500, and q is a safe prime.

Your program gets N and the name of the mistake, and must return p and q.
The sizes, conditions, limits, checks and words are the page's. The words are
in fixtures/messages.json, which the page reads too.

This file is for this classroom game only.
"""

from __future__ import annotations

import json
import secrets
from dataclasses import dataclass, field
from math import gcd, isqrt
from pathlib import Path

WORDS = json.loads((Path(__file__).resolve().parent / "fixtures" / "messages.json").read_text(encoding="utf-8"))
EXERCISES = (WORDS["exercise"],)
ERRORS = WORDS["errors"]
DETAILS = WORDS["details"]

WEAKNESSES = ("close-primes", "smooth-pminus1")
BITS = 48                  # the size asked for; a prime with a smooth p - 1 may come out larger
SMOOTH_BOUND = 10_000      # the bound that info() gives
GCD_BUDGET = 4             # counted calls to gcd
PUBLIC_LIMIT = 2           # calls to info
LARGEST_BUILT_IN = 500     # the largest prime used to build the smooth p - 1
FERMAT_CAP = 200_000       # a smooth-pminus1 modulus needs more Fermat steps than this
STAGE_TWO_BOUND = 400_000  # the lab's p-1 method also allows one prime up to this bound


class GameError(Exception):
    """A broken rule. The game ends as an error: never a win, never a loss."""


@dataclass
class Outcome:
    won: bool
    title: str
    detail: str
    record: dict = field(default_factory=dict)


# --- primes -----------------------------------------------------------------

def is_probable_prime(value: int) -> bool:
    """Miller-Rabin with the first 13 primes as bases (proven exact below 3.3 * 10^24)."""
    if value < 2:
        return False
    small = (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41)
    for prime in small:
        if value == prime:
            return True
        if value % prime == 0:
            return False
    d = value - 1
    power = 0
    while d % 2 == 0:
        d //= 2
        power += 1
    for base in small:
        x = pow(base, d, value)
        if x in (1, value - 1):
            continue
        for _ in range(power - 1):
            x = x * x % value
            if x == value - 1:
                break
        else:
            return False
    return True


def primes_through(limit: int) -> list[int]:
    sieve = bytearray(b"\x01") * (limit + 1)
    sieve[:2] = b"\x00\x00"
    for candidate in range(2, isqrt(limit) + 1):
        if sieve[candidate]:
            start = candidate * candidate
            sieve[start::candidate] = b"\x00" * (((limit - start) // candidate) + 1)
    return [value for value in range(2, limit + 1) if sieve[value]]


def prime_factors(value: int) -> list[int]:
    """The prime factors of a small number, smallest first, with repeats."""
    found = []
    divisor = 2
    while divisor * divisor <= value:
        while value % divisor == 0:
            found.append(divisor)
            value //= divisor
        divisor += 1 if divisor == 2 else 2
    return found + [value] if value > 1 else found


def random_prime(bits: int) -> int:
    while True:
        candidate = secrets.randbits(bits) | (1 << (bits - 1)) | 1
        if is_probable_prime(candidate):
            return candidate


def next_prime(value: int) -> int:
    candidate = value | 1
    while not is_probable_prime(candidate):
        candidate += 2
    return candidate


def safe_prime(bits: int) -> int:
    while True:
        p = 2 * random_prime(bits - 1) + 1
        if is_probable_prime(p):
            return p


def smooth_minus_one_prime(bits: int) -> int:
    pool = primes_through(LARGEST_BUILT_IN)
    while True:
        product = 2
        while product < 1 << (bits - 1):
            product *= secrets.choice(pool)
        if is_probable_prime(product + 1):
            return product + 1


# --- the weak modulus -------------------------------------------------------

def fermat_steps(p: int, q: int) -> int:
    """How many values Fermat's search tries before the one that works."""
    return (p + q) // 2 - (isqrt(p * q - 1) + 1)


def pminus1_factor(n: int, bound: int = SMOOTH_BOUND) -> int | None:
    """Pollard's p-1 method with one gcd. None when it finds nothing."""
    value = 2
    for prime in primes_through(bound):
        power = prime
        while power * prime <= bound:
            power *= prime
        value = pow(value, power, n)
    factor = gcd(value - 1, n)
    return factor if 1 < factor < n else None


def resists_other_methods(p: int, q: int) -> bool:
    """True when the lab's p-1 and p+1 methods both find nothing in p * q."""
    def smooth(value: int) -> bool:
        return prime_factors(value)[-1] <= SMOOTH_BOUND

    def second_stage(value: int) -> bool:
        factors = prime_factors(value)
        return factors[-1] <= STAGE_TWO_BOUND and all(factor <= SMOOTH_BOUND for factor in factors[:-1])

    # p-1 also fails when it catches p and q together: then its gcd is N.
    return (not any(smooth(value) for value in (p - 1, p + 1, q - 1, q + 1))
            and second_stage(p - 1) == second_stage(q - 1))


def fresh_primes(weakness: str) -> tuple[int, int]:
    """Two primes with the named weakness, where the other methods of the lab do not work."""
    half = BITS // 2
    while True:
        if weakness == "close-primes":
            p = random_prime(half)
            q = next_prime(p + 2)
            if resists_other_methods(p, q):
                return p, q
        elif weakness == "smooth-pminus1":
            p = smooth_minus_one_prime(half)
            q = safe_prime(half)
            if (p != q and pminus1_factor(p * q) is not None and fermat_steps(p, q) > FERMAT_CAP
                    and prime_factors(p + 1)[-1] > SMOOTH_BOUND):
                return p, q
        else:
            raise ValueError(f"unknown weakness {weakness!r}")


# --- the game ---------------------------------------------------------------

def _factor_bytes(raw: object, which: str, width: int) -> bytes:
    """Bytes, or a list of whole numbers from 0 to 255, as on the page."""
    def words(text: str, count: int = 0) -> str:
        return text.replace("{which}", which).replace("{width}", str(width)).replace("{count}", str(count))

    if isinstance(raw, (list, tuple)):
        if not all(type(item) in (int, float) and item == int(item) and 0 <= item <= 255 for item in raw):
            raise GameError(words(ERRORS["answer_type"]))
        raw = bytes(int(item) for item in raw)
    if not isinstance(raw, (bytes, bytearray, memoryview)):
        raise GameError(words(ERRORS["answer_type"]))
    value = bytes(memoryview(raw))
    if len(value) != width:
        raise GameError(words(ERRORS["answer_length"], len(value)))
    return value


class Game:
    """One fresh game. Every prime is drawn with the `secrets` module."""

    def __init__(self, n: int | None = None, weakness: str | None = None) -> None:
        self._weakness = secrets.choice(WEAKNESSES) if weakness is None else weakness
        if n is None:
            p, q = fresh_primes(self._weakness)
            n = p * q
        self._n = n
        self._width = (n.bit_length() + 7) // 8
        self._public_calls = 0
        self._gcd_calls = 0
        self._closed = False

    def _check_open(self) -> None:
        if self._closed:
            raise GameError(ERRORS["shared_ended"])

    def info(self, argument: object = None) -> dict:
        """N, the name of the weakness and the limits. Free, at most twice per game."""
        self._check_open()
        self._public_calls += 1
        if self._public_calls > PUBLIC_LIMIT:
            self._closed = True
            raise GameError(ERRORS["shared_info_limit"])
        return {
            "n": str(self._n),
            "weakness": self._weakness,
            "factor_bytes": self._width,
            "smooth_bound": SMOOTH_BOUND,
            "gcd_budget": GCD_BUDGET,
        }

    def gcd(self, argument: object = None) -> str:
        """gcd(value, N). The value and the answer are whole numbers written as text."""
        self._check_open()
        self._gcd_calls += 1
        if self._gcd_calls > GCD_BUDGET:
            self._closed = True
            raise GameError(ERRORS["shared_over_budget"].replace("{count}", str(self._gcd_calls)))
        if (type(argument) is not str or not argument.isascii() or not argument.isdecimal()
                or (argument != "0" and argument.startswith("0"))):
            self._closed = True
            raise GameError(ERRORS["gcd_input"])
        return str(gcd(int(argument), self._n))

    def finish(self, answer: object) -> Outcome:
        """Judge the answer. A wrong shape, type or length ends the game as an error."""
        self._check_open()
        self._closed = True
        if not isinstance(answer, (list, tuple)) or len(answer) != 2:
            raise GameError(ERRORS["answer_shape"])
        left = int.from_bytes(_factor_bytes(answer[0], "smaller", self._width), "big")
        right = int.from_bytes(_factor_bytes(answer[1], "larger", self._width), "big")
        return judge(self._n, left, right, self._weakness, self._gcd_calls)


def judge(n: int, left: int, right: int, weakness: str = WEAKNESSES[0], gcd_calls: int = 0) -> Outcome:
    """The page's three conditions, in the page's order. It uses N only, never a stored p or q."""
    ascending = left < right
    multiplies_back = left > 1 and right < n and left * right == n
    probable_primes = left > 1 and right < n and is_probable_prime(left) and is_probable_prime(right)
    won = ascending and multiplies_back and probable_primes
    if won:
        detail = DETAILS["won"].replace("{used}", str(gcd_calls)).replace("{budget}", str(GCD_BUDGET))
    elif not ascending:
        detail = DETAILS["order"]
    elif not multiplies_back:
        detail = DETAILS["product"]
    else:
        detail = DETAILS["prime"]
    return Outcome(
        won=won,
        title=WORDS["titles"]["won" if won else "lost"],
        detail=detail,
        record={
            "weakness": weakness,
            "factor_bytes": (n.bit_length() + 7) // 8,
            "ascending": ascending,
            "multiplies_back": multiplies_back,
            "probable_primes": probable_primes,
            "gcd_calls": gcd_calls,
            "gcd_budget": GCD_BUDGET,
        },
    )


def create_game(exercise: str = EXERCISES[0], **fixed) -> Game:
    """A fresh game. Tests may fix n and weakness."""
    if exercise not in EXERCISES:
        raise ValueError(f"unknown exercise {exercise!r}; this kit has {', '.join(EXERCISES)}")
    return Game(**fixed)
