from math import isqrt


def _primes_through(limit: int) -> list[int]:
    sieve = bytearray(b"\x01") * (limit + 1)
    sieve[:2] = b"\x00\x00"
    for candidate in range(2, isqrt(limit) + 1):
        if sieve[candidate]:
            start = candidate * candidate
            sieve[start::candidate] = b"\x00" * (((limit - start) // candidate) + 1)
    return [value for value in range(2, limit + 1) if sieve[value]]


def _fermat(n: int) -> tuple[int, int]:
    # n = a*a - b*b = (a - b)(a + b). Close primes: a is just above the square root of n.
    a = isqrt(n)
    if a * a < n:
        a += 1
    while True:
        square = a * a - n
        b = isqrt(square)
        if b * b == square:
            return a - b, a + b
        a += 1


def _pollard_pminus1(oracle, n: int, bound: int) -> tuple[int, int]:
    # Raise 2 to every prime power up to the bound. If p - 1 has only small prime
    # factors, the result is 1 modulo p, so p divides both value - 1 and n.
    value = 2
    for prime in _primes_through(bound):
        power = prime
        while power * prime <= bound:
            power *= prime
        value = pow(value, power, n)
    factor = int(oracle.gcd(str(value - 1)))
    if factor in (1, n):
        raise RuntimeError("the p-1 method found no factor")
    return factor, n // factor


def recover(oracle) -> tuple[bytes, bytes]:
    public = oracle.info()
    n = int(public["n"])
    width = public["factor_bytes"]
    if public["weakness"] == "close-primes":
        factors = _fermat(n)
    elif public["weakness"] == "smooth-pminus1":
        factors = _pollard_pminus1(oracle, n, public["smooth_bound"])
    else:
        raise ValueError("unknown weakness")
    smaller, larger = sorted(factors)
    return smaller.to_bytes(width, "big"), larger.to_bytes(width, "big")
