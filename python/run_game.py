"""Run a student's recover function against fresh local Factor Forge trials."""

from __future__ import annotations

import argparse
import importlib.util
from pathlib import Path

from oracle import FactorRecoveryOracle


def load_recover(path: Path):
    spec = importlib.util.spec_from_file_location("student_solution", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"could not load {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    recover = getattr(module, "recover", None)
    if not callable(recover):
        raise TypeError("solution must define recover(oracle) -> tuple[bytes, bytes]")
    return recover


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--trials", type=int, default=6)
    parser.add_argument("--solution", type=Path, default=Path("starters/recover.py"))
    args = parser.parse_args()
    if not 1 <= args.trials <= 20:
        parser.error("--trials must be from 1 through 20")
    recover = load_recover(args.solution)
    successes = 0
    for trial in range(1, args.trials + 1):
        oracle = FactorRecoveryOracle()
        public = oracle.info()
        won, record = oracle.judge(recover(oracle))
        successes += int(won)
        print(
            f"trial {trial}: {public['weakness']} — "
            f"{'recovered' if won else 'rejected'} ({record['gcd_calls']} gcd calls)"
        )
    print(f"successes: {successes}/{args.trials}")
    print("scope: fresh 48-bit teaching moduli with one declared weakness")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
