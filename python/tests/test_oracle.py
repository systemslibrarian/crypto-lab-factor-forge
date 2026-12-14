import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "solutions"))

from oracle import GCD_BUDGET, FactorRecoveryOracle
from weak_factor import recover


class FactorRecoveryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fixtures = json.loads(
            (ROOT / "fixtures" / "oracle-fixtures.json").read_text()
        )["cases"]

    def test_reference_solution_recovers_both_fixture_families(self):
        for fixture in self.fixtures:
            with self.subTest(fixture["id"]):
                oracle = FactorRecoveryOracle(fixture)
                won, record = oracle.judge(recover(oracle))
                self.assertTrue(won)
                self.assertTrue(record["multiplies_back"])
                self.assertLessEqual(record["gcd_calls"], GCD_BUDGET)

    def test_shared_gcd_fixtures_are_reproduced(self):
        for fixture in self.fixtures:
            with self.subTest(fixture["id"]):
                oracle = FactorRecoveryOracle(fixture)
                self.assertEqual(oracle.gcd(fixture["gcd_input"]), fixture["gcd_output"])

    def test_wrong_pair_and_order_are_rejected(self):
        fixture = self.fixtures[0]
        width = fixture["factor_bytes"]
        p = int(fixture["p"]).to_bytes(width, "big")
        q = int(fixture["q"]).to_bytes(width, "big")
        won, record = FactorRecoveryOracle(fixture).judge((q, p))
        self.assertFalse(won)
        self.assertFalse(record["ascending"])
        won, record = FactorRecoveryOracle(fixture).judge((p, p))
        self.assertFalse(won)
        self.assertFalse(record["multiplies_back"])

    def test_gcd_schema_and_budgets_fail_closed(self):
        oracle = FactorRecoveryOracle(self.fixtures[0])
        with self.assertRaisesRegex(TypeError, "canonical"):
            oracle.gcd("01")
        for _ in range(GCD_BUDGET):
            oracle.gcd("1")
        with self.assertRaisesRegex(RuntimeError, "Over budget"):
            oracle.gcd("1")

        public = FactorRecoveryOracle(self.fixtures[0])
        public.info()
        public.info()
        with self.assertRaisesRegex(RuntimeError, "public-call limit"):
            public.info()

    def test_return_shape_and_width_fail_closed(self):
        fixture = self.fixtures[0]
        width = fixture["factor_bytes"]
        with self.assertRaisesRegex(TypeError, "tuple"):
            FactorRecoveryOracle(fixture).judge([bytes(width), bytes(width)])
        with self.assertRaisesRegex(TypeError, "exactly"):
            FactorRecoveryOracle(fixture).judge((bytes(width - 1), bytes(width - 1)))


if __name__ == "__main__":
    unittest.main()
