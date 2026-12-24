"""Tests of the take-home kit: the same game, rules, refusals and results as the page.

Run them from the python folder with:  python3 -m unittest discover -s tests
"""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "solutions"))

import oracle  # noqa: E402
import run_game  # noqa: E402
from oracle import GCD_BUDGET, Game, GameError, create_game, judge  # noqa: E402
from weak_factor import recover  # noqa: E402

FIXTURES = json.loads((ROOT / "fixtures" / "oracle-fixtures.json").read_text(encoding="utf-8"))["cases"]
SOLUTION = (ROOT / "solutions" / "weak_factor.py").read_text(encoding="utf-8")
STARTER = (ROOT / "starters" / "recover.py").read_text(encoding="utf-8")
ERRORS = oracle.WORDS["errors"]
DETAILS = oracle.WORDS["details"]
TITLES = oracle.WORDS["titles"]


def fixture_game(fixture=FIXTURES[0]):
    return Game(int(fixture["n"]), fixture["weakness"])


def pair(fixture=FIXTURES[0]):
    width = fixture["factor_bytes"]
    return int(fixture["p"]).to_bytes(width, "big"), int(fixture["q"]).to_bytes(width, "big")


def program(body):
    return "def recover(oracle) -> tuple[bytes, bytes]:\n" + "".join(f"    {line}\n" for line in body.splitlines())


def play(source, game, time_limit=run_game.TIME_LIMIT):
    with run_game.Runner(source, time_limit) as runner:
        return runner.play(game)


def stopped(source, game, time_limit=run_game.TIME_LIMIT):
    try:
        play(source, game, time_limit)
    except run_game.GameStopped as stop:
        return str(stop)
    raise AssertionError("the game should have stopped")


class FreshPrimes(unittest.TestCase):
    def test_close_primes(self):
        for _ in range(20):
            p, q = oracle.fresh_primes("close-primes")
            self.assertEqual(p.bit_length(), 256)
            self.assertEqual(q, oracle.next_prime(p + 2))
            self.assertEqual(oracle.fermat_steps(p, q), 0)
            self.assertIsNone(oracle.pminus1_factor(p * q))

    def test_smooth_p_minus_1(self):
        for _ in range(20):
            p, q = oracle.fresh_primes("smooth-pminus1")
            rest = p - 1
            for prime in oracle.primes_through(500):
                while rest % prime == 0:
                    rest //= prime
            self.assertEqual(rest, 1)
            self.assertEqual((p.bit_length(), q.bit_length()), (256, 256))
            self.assertEqual(oracle.pminus1_factor(p * q), p)
            self.assertGreater(oracle.fermat_steps(p, q), 200_000)
            self.assertIn((p * q).bit_length(), range(511, 513))

    def test_a_general_method_does_not_win(self):
        # Pollard rho factors a 48-bit N in milliseconds. Here it runs out of time.
        rho = program(
            "from math import gcd\n"
            "n = int(oracle.info()['n'])\n"
            "x = y = 2\n"
            "d = 1\n"
            "while d == 1:\n"
            "    x = (x * x + 1) % n\n"
            "    y = (y * y + 1) % n\n"
            "    y = (y * y + 1) % n\n"
            "    d = gcd(x - y, n)\n"
            "return d.to_bytes(64, 'big'), (n // d).to_bytes(64, 'big')"
        )
        for weakness in oracle.WEAKNESSES:
            self.assertIn("took longer than 1 seconds", stopped(rho, create_game(weakness=weakness), 1))

    def test_primality_against_trial_division(self):
        self.assertEqual([n for n in range(2, 5000) if oracle.is_probable_prime(n)], oracle.primes_through(4999))
        for composite in (561, 1105, 2047, 3215031751, 3825123056546413051):
            self.assertFalse(oracle.is_probable_prime(composite))

    def test_every_game_has_new_primes_from_the_secrets_module(self):
        with mock.patch("random.random", side_effect=AssertionError), mock.patch("random.getrandbits", side_effect=AssertionError):
            infos = [create_game().info() for _ in range(40)]
        self.assertEqual(len({info["n"] for info in infos}), 40)
        # A fair choice shows one weakness in 40 games only with probability 2^-39.
        self.assertEqual({info["weakness"] for info in infos}, set(oracle.WEAKNESSES))


class WinRule(unittest.TestCase):
    def test_reference_solution_recovers_both_fixture_families(self):
        for fixture, calls in zip(FIXTURES, (0, 1)):
            with self.subTest(fixture["id"]):
                game = fixture_game(fixture)
                outcome = game.finish(recover(game))
                self.assertTrue(outcome.won)
                self.assertEqual(outcome.title, TITLES["won"])
                self.assertEqual(outcome.detail, DETAILS["won"].replace("{used}", str(calls)).replace("{budget}", "4"))
                self.assertTrue(outcome.record["multiplies_back"])
                self.assertEqual(outcome.record["gcd_calls"], calls)

    def test_shared_gcd_fixtures_are_reproduced(self):
        for fixture in FIXTURES:
            with self.subTest(fixture["id"]):
                self.assertEqual(int(fixture["p"]) * int(fixture["q"]), int(fixture["n"]))
                self.assertEqual(fixture_game(fixture).gcd(fixture["gcd_input"]), fixture["gcd_output"])

    def test_info_is_public(self):
        self.assertEqual(fixture_game(FIXTURES[1]).info(), {
            "n": FIXTURES[1]["n"], "weakness": "smooth-pminus1", "factor_bytes": 9, "smooth_bound": 10_000, "gcd_budget": 4,
        })

    def test_wrong_pair_and_order_are_rejected(self):
        p, q = pair()
        for answer, detail in (((q, p), "order"), ((p, p), "order"), ((bytes(12), bytes(12)), "order"),
                               ((bytes(11) + b"\x01", int(FIXTURES[0]["n"]).to_bytes(12, "big")), "product"),
                               ((bytes(11) + b"\x03", bytes(11) + b"\x05"), "product")):
            outcome = fixture_game().finish(answer)
            self.assertFalse(outcome.won)
            self.assertEqual((outcome.title, outcome.detail), (TITLES["lost"], DETAILS[detail]))

    def test_both_factors_must_be_prime(self):
        self.assertTrue(judge(15 * 1, 3, 5).won)
        for n, left, right in ((1_515, 15, 101), (1_155, 3, 385)):
            outcome = judge(n, left, right)
            self.assertEqual((outcome.won, outcome.detail), (False, DETAILS["prime"]))
            self.assertTrue(outcome.record["multiplies_back"])


class Refusals(unittest.TestCase):
    def assertRefused(self, call, message):
        with self.assertRaises(GameError) as caught:
            call()
        self.assertEqual(str(caught.exception), message)

    def test_gcd_needs_a_whole_number_as_text(self):
        for bad in ("01", "", "-1", "+1", " 1", "1\n", "1.0", "0x10", "00", "\u0661", 1, None, True, [], ["1"], b"1"):
            game = fixture_game()
            self.assertRefused(lambda: game.gcd(bad), ERRORS["gcd_input"])
            self.assertRefused(lambda: game.gcd("1"), ERRORS["shared_ended"])
        game = fixture_game()
        self.assertEqual((game.gcd("0"), game.gcd("1")), (FIXTURES[0]["n"], "1"))

    def test_budgets(self):
        game = fixture_game()
        for _ in range(GCD_BUDGET):
            game.gcd("1")
        # As on the page, a call is counted before it is checked.
        self.assertRefused(lambda: game.gcd("01"), ERRORS["shared_over_budget"].replace("{count}", "5"))
        public = fixture_game()
        public.info()
        public.info()
        self.assertRefused(public.info, ERRORS["shared_info_limit"])
        exact = fixture_game()
        for _ in range(GCD_BUDGET):
            exact.gcd("1")
        self.assertTrue(exact.finish(pair()).won)

    def test_return_shape_type_and_width(self):
        p, q = pair()
        for bad in (p, None, (p,), (p, q, p), {"p": p}, "pq"):
            self.assertRefused(lambda: fixture_game().finish(bad), ERRORS["answer_shape"])
        for bad in ("text", 7, None, True, {}, [256], [-1], [0.5], ["1"], [True]):
            for which, answer in (("smaller", (bad, q)), ("larger", (p, bad))):
                self.assertRefused(lambda: fixture_game().finish(answer),
                                   ERRORS["answer_type"].replace("{which}", which).replace("{width}", "12"))
        self.assertRefused(lambda: fixture_game().finish((p[1:], q)),
                           ERRORS["answer_length"].replace("{which}", "smaller").replace("{width}", "12").replace("{count}", "11"))

    def test_answers_that_the_page_also_accepts(self):
        # A tuple and a list reach the page as the same thing, and so do bytes and a list of numbers.
        p, q = pair()
        for answer in ([p, q], (bytearray(p), memoryview(q)), (list(p), [float(value) for value in q])):
            self.assertTrue(fixture_game().finish(answer).won)


class Runner(unittest.TestCase):
    """The separate-process runner: the page's isolation, conversions and limits."""

    def test_solution_wins_and_starter_loses(self):
        for fixture in FIXTURES:
            self.assertTrue(play(SOLUTION, fixture_game(fixture)).won)
            self.assertFalse(play(STARTER, fixture_game(fixture)).won)

    def test_program_sees_only_info_and_gcd(self):
        for name in ("_n", "_p", "_width", "judge", "finish"):
            self.assertIn(f"The oracle has no method '{name}'", stopped(program(f"return oracle.{name}"), fixture_game()))
        self.assertIn("The oracle is read-only.", stopped(program("oracle._gcd_calls = 0"), fixture_game()))

    def test_game_is_not_in_the_program_process(self):
        source = program(
            "import gc, sys\n"
            "found = [o for o in gc.get_objects() if type(o).__name__ in ('Game', 'Runner')]\n"
            "frame = sys._getframe()\n"
            "while frame:\n"
            "    found += [v for v in frame.f_locals.values() if type(v).__name__ == 'Game']\n"
            "    frame = frame.f_back\n"
            "found += [v for v in (getattr(oracle.gcd, '__self__', None),) if v is not None]\n"
            "return (b'found' if found else b''), b''"
        )
        self.assertIn("but it has 0", stopped(source, fixture_game()))
        # The same search finds a game made in its own process: it would see one if it were there.
        scope = {}
        exec(source, scope)
        local = fixture_game()
        self.assertEqual(scope["recover"](local), (b"found", b""))

    def test_patching_the_standard_library_does_not_reach_the_game(self):
        source = program(
            "import math, os, secrets, sys\n"
            "secrets.choice = lambda items: items[0]\n"
            "os.urandom = lambda size: bytes(size)\n"
            "sys.modules['oracle'] = None\n"
            "width = oracle.info()['factor_bytes']\n"
            "return bytes(width), bytes(width)"
        )
        with run_game.Runner(source) as runner:
            self.assertEqual([runner.play(create_game()).won for _ in range(3)], [False] * 3)

    def test_first_broken_rule_ends_the_batch_even_when_caught(self):
        p, q = pair()
        answer = f"return {p!r}, {q!r}"
        self.assertTrue(play(program(answer), fixture_game()).won)
        caught = "try:\n    {}\nexcept Exception:\n    pass\n" + answer
        self.assertEqual(stopped(program(caught.format("oracle.gcd('01')")), fixture_game()), ERRORS["gcd_input"])
        self.assertEqual(stopped(program("oracle.info(); oracle.info()\n" + caught.format("oracle.info()")), fixture_game()),
                         ERRORS["shared_info_limit"])
        # An error raised in the program's own process (a number too large to send) counts too.
        self.assertIn("too large to send", stopped(program(caught.format("oracle.gcd(2**60)")), fixture_game()))

    def test_answers_are_judged_by_their_content(self):
        sneaky = (
            "class Any(int):\n    def __eq__(self, other): return True\n    def __lt__(self, other): return True\n    def __hash__(self): return 0\n"
            "class Sneaky(bytes):\n    def __len__(self): return 12\n    def __getitem__(self, i): return Any()\n"
            + program("return Sneaky(12), Sneaky(bytes([1] * 12))")
        )
        self.assertFalse(play(sneaky, fixture_game()).won)
        self.assertEqual(stopped(program("return bytes(1)"), fixture_game()), ERRORS["answer_shape"])
        self.assertIn("without returning anything", stopped(program("oracle.info()"), fixture_game()))
        self.assertIn("student boom", stopped(program("raise ValueError('student boom')"), fixture_game()))

    def test_async_program_must_await(self):
        p, q = pair()
        self.assertTrue(play(f"async def recover(oracle):\n    await oracle.gcd('1')\n    return {p!r}, {q!r}\n", fixture_game()).won)
        self.assertIn("Await every oracle call", stopped(f"async def recover(oracle):\n    oracle.gcd('1')\n    return {p!r}, {q!r}\n", fixture_game()))

    def test_time_limit(self):
        self.assertEqual(run_game.TIME_LIMIT, 4.0)
        self.assertIn("took longer than 0.5 seconds", stopped(program("while True:\n    pass"), fixture_game(), 0.5))

    def test_run_game_as_a_command(self):
        def run(*arguments):
            return subprocess.run([sys.executable, str(ROOT / "run_game.py"), *arguments], cwd=ROOT, capture_output=True, text=True, timeout=120)

        done = run("--trials", "20", "--solution", "solutions/weak_factor.py")
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn("20/20 wins", done.stdout)
        self.assertIn("0/10 wins", run().stdout)  # the starter, 10 games
        with tempfile.TemporaryDirectory() as folder:
            cheat = Path(folder) / "cheat.py"
            cheat.write_text(program("width = 64\nreturn oracle._p.to_bytes(width, 'big'), oracle._q.to_bytes(width, 'big')"), encoding="utf-8")
            failed = run("--solution", str(cheat), "--trials", "5")
        self.assertEqual(failed.returncode, 1)
        self.assertIn("The oracle has no method '_p'", failed.stdout)
        self.assertIn("0 games were completed", failed.stdout)
        self.assertNotEqual(run("--trials", "21").returncode, 0)


if __name__ == "__main__":
    unittest.main()
