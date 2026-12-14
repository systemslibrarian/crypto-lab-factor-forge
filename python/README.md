# Factor Forge Python kit

Write `recover(oracle) -> tuple[bytes, bytes]` and run it against the same weak-modulus game as the browser:

```bash
python3 run_game.py --trials 6 --solution starters/recover.py
python3 run_game.py --trials 6 --solution solutions/weak_factor.py
python3 -m unittest discover -s tests -v
```

`oracle.info()` returns `n` as a decimal string, the declared weakness (`close-primes` or `smooth-pminus1`), the byte width of each returned factor, the public smoothness bound, and the four-call gcd budget. `oracle.gcd(str(value))` accepts one canonical non-negative decimal string and returns `gcd(value, n)` as a decimal string.

Every trial generates fresh probable primes, proves that the named bounded method succeeds and that an inappropriate bounded method fails, then reveals only the public modulus and weakness family. Return the two prime factors in ascending order. Each factor must be unsigned big-endian bytes padded to the full byte width of `n`.

The reference solution dispatches to Fermat's difference of squares for nearby primes and Pollard p−1 for the smooth case. The checker independently tests primality and exact multiplication; it does not compare the answer with the generator's hidden factors. This is a measurement on fresh 48-bit teaching moduli, not a claim that general RSA moduli are easy to factor.
