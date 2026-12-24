def recover(oracle) -> tuple[bytes, bytes]:
    public = oracle.info()
    n = int(public["n"])
    width = public["factor_bytes"]
    weakness = public["weakness"]
    print("n =", n, "weakness:", weakness)

    # TODO: find the two prime factors of n. Use the method that fits the weakness.
    # oracle.gcd(str(x)) returns gcd(x, n), also as text: int(...) makes it a number.
    smaller, larger = 0, 0

    # Each factor goes back as bytes, padded to the byte width of n.
    return smaller.to_bytes(width, "big"), larger.to_bytes(width, "big")
