"""Standard-library oracle for Factor Forge's weak-modulus recovery game."""

from __future__ import annotations

from math import gcd, isqrt
import secrets

BITS = 48
SMOOTH_BOUND = 10_000
GCD_BUDGET = 4
PUBLIC_LIMIT = 2
FERMAT_CAP = 200_000


def is_probable_prime(value: int) -> bool:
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
        if base >= value:
            continue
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


def _random_prime(bits: int) -> int:
    while True:
        candidate = secrets.randbits(bits) | (1 << (bits - 1)) | 1
        if is_probable_prime(candidate):
            return candidate


def _next_prime(value: int) -> int:
    candidate = value | 1
    while not is_probable_prime(candidate):
        candidate += 2
    return candidate


def _safe_prime(bits: int) -> int:
    while True:
        q = _random_prime(bits - 1)
        p = 2 * q + 1
        if p.bit_length() == bits and is_probable_prime(p):
            return p


def _primes_through(limit: int) -> list[int]:
    sieve = bytearray(b"\x01") * (limit + 1)
    sieve[:2] = b"\x00\x00"
    for candidate in range(2, isqrt(limit) + 1):
        if sieve[candidate]:
            start = candidate * candidate
            sieve[start::candidate] = b"\x00" * (((limit - start) // candidate) + 1)
    return [value for value in range(2, limit + 1) if sieve[value]]


def _smooth_minus_one_prime(bits: int) -> int:
    primes = _primes_through(500)
    target = 1 << (bits - 1)
    for _ in range(20_000):
        product = 2
        while product < target:
            product *= secrets.choice(primes)
        candidate = product + 1
        if candidate.bit_length() == bits and is_probable_prime(candidate):
            return candidate
    raise RuntimeError("could not generate a smooth p-minus-one prime")


def _fermat_factor(n: int, cap: int = FERMAT_CAP) -> tuple[int, int] | None:
    a = isqrt(n)
    if a * a < n:
        a += 1
    for _ in range(cap):
        square = a * a - n
        b = isqrt(square)
        if b * b == square:
            return a - b, a + b
        a += 1
    return None


def _pminus_factor(n: int, bound: int = SMOOTH_BOUND) -> int | None:
    value = 2
    for prime in _primes_through(bound):
        power = prime
        while power * prime <= bound:
            power *= prime
        value = pow(value, power, n)
    factor = gcd(value - 1, n)
    return factor if 1 < factor < n else None


def _fresh_case(weakness: str) -> tuple[int, int]:
    half = BITS // 2
    for _ in range(80):
        if weakness == "close-primes":
            p = _random_prime(half)
            q = _next_prime(p + 2)
            n = p * q
            if _fermat_factor(n) and _pminus_factor(n) is None:
                return p, q
        elif weakness == "smooth-pminus1":
            p = _smooth_minus_one_prime(half)
            q = _safe_prime(half)
            n = p * q
            if _pminus_factor(n) and _fermat_factor(n) is None:
                return p, q
        else:
            raise ValueError("unknown weakness family")
    raise RuntimeError("could not generate and prove a weak modulus")


class FactorRecoveryOracle:
    def __init__(self, fixture: dict | None = None) -> None:
        if fixture is None:
            self._weakness = secrets.choice(("close-primes", "smooth-pminus1"))
            self._p, self._q = _fresh_case(self._weakness)
        else:
            self._weakness = fixture["weakness"]
            self._p = int(fixture["p"])
            self._q = int(fixture["q"])
        self._n = self._p * self._q
        self._width = (self._n.bit_length() + 7) // 8
        self._public_calls = 0
        self._gcd_calls = 0

    def info(self) -> dict:
        self._public_calls += 1
        if self._public_calls > PUBLIC_LIMIT:
            raise RuntimeError(f"Over public-call limit: info may be called {PUBLIC_LIMIT} times")
        return {
            "n": str(self._n),
            "weakness": self._weakness,
            "factor_bytes": self._width,
            "smooth_bound": SMOOTH_BOUND,
            "gcd_budget": GCD_BUDGET,
        }

    def gcd(self, value: str) -> str:
        if type(value) is not str or not value.isascii() or not value.isdecimal():
            raise TypeError("gcd expects one canonical non-negative decimal string")
        if value != "0" and value.startswith("0"):
            raise TypeError("gcd expects one canonical non-negative decimal string")
        self._gcd_calls += 1
        if self._gcd_calls > GCD_BUDGET:
            raise RuntimeError(f"Over budget: this game allows {GCD_BUDGET} gcd calls")
        return str(gcd(int(value), self._n))

    def judge(self, answer: tuple[bytes, bytes]) -> tuple[bool, dict]:
        if type(answer) is not tuple or len(answer) != 2:
            raise TypeError("recover must return tuple[bytes, bytes]")
        if any(type(value) is not bytes or len(value) != self._width for value in answer):
            raise TypeError(f"each returned factor must be exactly {self._width} bytes")
        left, right = (int.from_bytes(value, "big") for value in answer)
        record = {
            "ascending": left < right,
            "multiplies_back": left > 1 and right < self._n and left * right == self._n,
            "probable_primes": is_probable_prime(left) and is_probable_prime(right),
            "gcd_calls": self._gcd_calls,
        }
        return all(record[key] for key in ("ascending", "multiplies_back", "probable_primes")), record
