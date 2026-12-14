def recover(oracle) -> tuple[bytes, bytes]:
    public = oracle.info()
    n = int(public["n"])
    width = public["factor_bytes"]
    weakness = public["weakness"]

    # TODO: use the declared weakness to recover two prime factors of n.
    # oracle.gcd(str(value)) accepts a canonical decimal string and returns one.
    _ = (n, weakness)
    return bytes(width), bytes(width)
