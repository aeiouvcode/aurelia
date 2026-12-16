"""guards.py - five mechanisms from the instrument-defects catalogue.

Dependency-free. Standard library only, no network at import or in any function
here, no project imports. Copy this file into a harness and import it:

    from guards import assert_population, Probe, compare_outputs, fetch_url

Run it directly to run its own self-test:

    python3 guards.py                 # self-test, exit 0 when every arm holds
    python3 guards.py --mutate NAME   # neuter one mechanism; the self-test must FAIL

Every mechanism here exists because a rule that must be remembered is a wish and
a build that fails is a rule. Each ships with the mutant it catches, and the
self-test proves both arms: the bad case is caught WITH the mechanism and
escapes WITHOUT it. A helper whose test would pass without the helper is the
same defect one level up.
"""

import sys
import time as _time
import urllib.parse as _urlparse

__all__ = [
    "EmptyPopulation", "assert_population",
    "StaleReply", "ProbeTimeout", "Probe",
    "CompareResult", "compare_outputs",
    "fetch_url",
    "selftest",
]


# 1. Population before iteration -------------------------------------------

class EmptyPopulation(AssertionError):
    """Raised when a collection a loop is about to consume is empty."""


def assert_population(collection, label):
    """Assert the collection the loop CONSUMES, and return it for the loop.

    Callers must iterate the return value, not the original argument, or the
    assertion is decoration:

        for row in assert_population(rows_matching(pattern), "charge rows"):
            ...

    Applied to the input before a filter, a filter that matches nothing passes
    this helper - which is the mutant it exists to catch.
    """
    items = list(collection)
    if not items:
        raise EmptyPopulation(
            "population is empty: %s found 0 items, so every check below would be "
            "a check on nothing" % label)
    return items


# 2. A probe reply must carry this request's nonce and arrive inside the caller's timeout --

class StaleReply(RuntimeError):
    """A reply arrived without the nonce of the request that is waiting for it."""


class ProbeTimeout(RuntimeError):
    """No reply, or a reply that took longer than the caller allowed."""


class Probe:
    """Ask a transport for a value and accept only a reply to THIS request.

    The timeout lives in the caller, not in the probe: a probe that is stuck
    cannot report that it is stuck. The nonce is per request, because a reused
    nonce matches a stale reply as happily as a fresh one.

        p = Probe(transport, timeout_s=2.0)
        value = p.ask({"op": "state"})     # transport(payload, nonce) -> {"nonce":..., "value":...}
    """

    def __init__(self, transport, timeout_s, clock=_time.monotonic):
        self._transport = transport
        self._timeout_s = float(timeout_s)
        self._clock = clock
        self._issued = 0

    def ask(self, payload):
        self._issued += 1
        nonce = "probe-%d-%d" % (id(self), self._issued)
        started = self._clock()
        reply = self._transport(payload, nonce)
        elapsed = self._clock() - started
        if reply is None:
            raise ProbeTimeout("probe %s got no reply" % nonce)
        if reply.get("nonce") != nonce:
            raise StaleReply(
                "probe %s got a reply for %r; a value without this request's nonce "
                "is not this request's value" % (nonce, reply.get("nonce")))
        if elapsed > self._timeout_s:
            raise ProbeTimeout(
                "probe %s replied after %.3fs against a %.3fs budget"
                % (nonce, elapsed, self._timeout_s))
        return reply.get("value")


# 3. Two questions about a generated artifact, never one ------------------

class CompareResult(tuple):
    """(deterministic, current) - both answers, and no single-answer call."""

    __slots__ = ()

    def __new__(cls, deterministic, current):
        return tuple.__new__(cls, (bool(deterministic), bool(current)))

    deterministic = property(lambda self: self[0])
    current = property(lambda self: self[1])

    def __repr__(self):
        return "CompareResult(deterministic=%r, current=%r)" % self


def compare_outputs(regen_a, regen_b, committed):
    """Compare two regenerations and the committed artifact.

    Determinism cannot be judged from one regeneration, which is why this takes
    two: comparing the artifact only to its template is what passed on a page
    that had reverted, because matching the template was true and irrelevant.
    """
    return CompareResult(regen_a == regen_b, regen_a == committed)


# 4. A fetch helper that cannot read a path and always cache-busts ---------

def fetch_url(url, fetch, nonce=None):
    """Fetch an http(s) URL through `fetch`, always cache-busted.

    There is no code path here that opens a local file: a harness that can read
    a path can test the wrong object. A bare URL without a cache-buster can
    serve yesterday's bytes and be called live.
    """
    parts = _urlparse.urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.netloc:
        raise ValueError(
            "fetch_url takes an http(s) URL, not %r: a harness with a file path can "
            "test the wrong object" % (url,))
    query = dict(_urlparse.parse_qsl(parts.query))
    query["cb"] = nonce or "%d" % int(_time.time() * 1000)
    return fetch(_urlparse.urlunsplit(
        (parts.scheme, parts.netloc, parts.path, _urlparse.urlencode(query), "")))


# 5. The self-test, and the mutants that must break it ---------------------

def _raises(exc, fn):
    try:
        fn()
    except exc:
        return True
    except Exception:
        return False
    return False


def _arms():
    """One entry per mechanism: (name, flags-the-bad-case with it, same without it).

    Every arm returns whether the bad case was flagged. The mechanism is proven
    only when its arm flags and the naive arm beside it does not."""
    def transport_stale(payload, nonce):
        return {"nonce": "probe-from-an-earlier-request", "value": 7}

    def transport_fresh(payload, nonce):
        return {"nonce": nonce, "value": 7}

    ticks = iter([0.0, 5.0])

    return [
        ("population",
         lambda: _raises(EmptyPopulation, lambda: assert_population([], "rows")),
         lambda: _raises(EmptyPopulation, lambda: [row for row in []])),
        ("nonce",
         lambda: _raises(StaleReply, lambda: Probe(transport_stale, 2.0).ask({"op": "state"})),
         lambda: _raises(StaleReply, lambda: transport_stale({"op": "state"}, "probe-x")["value"])),
        ("timeout",
         lambda: _raises(ProbeTimeout,
                         lambda: Probe(transport_fresh, 2.0, clock=lambda: next(ticks)).ask({"op": "state"})),
         lambda: _raises(ProbeTimeout, lambda: transport_fresh({"op": "state"}, "probe-x")["value"])),
        ("compare",
         lambda: compare_outputs(b"v2", b"v2", b"v1").current is False,
         lambda: (b"v2" == b"v2") is False),
        ("fetch",
         lambda: _raises(ValueError, lambda: fetch_url("/tmp/page.html", lambda u: b"")),
         lambda: _raises(ValueError, lambda: open("/etc/hostname", "rb").read())),
    ]


def selftest(verbose=True):
    ok = True
    for name, flags_with, flags_without in _arms():
        caught = bool(flags_with())
        escapes = not bool(flags_without())
        good = caught and escapes
        ok = ok and good
        if verbose:
            print("%-11s caught-with=%-5s escapes-without=%-5s %s"
                  % (name, caught, escapes, "ok" if good else "BROKEN"))
    return ok


MUTANTS = {
    "population": lambda: globals().__setitem__(
        "assert_population", lambda collection, label: list(collection)),
    "nonce": lambda: setattr(Probe, "ask", _mutant_ask_nonce),
    "timeout": lambda: setattr(Probe, "ask", _mutant_ask_timeout),
    "compare": lambda: globals().__setitem__(
        "compare_outputs", lambda a, b, committed: CompareResult(True, True)),
    "fetch": lambda: globals().__setitem__(
        "fetch_url", lambda url, fetch, nonce=None: fetch(url)),
}


def _mutant_ask_nonce(self, payload):
    self._issued += 1
    nonce = "probe-%d-%d" % (id(self), self._issued)
    reply = self._transport(payload, nonce)
    return None if reply is None else reply.get("value")


def _mutant_ask_timeout(self, payload):
    self._issued += 1
    nonce = "probe-%d-%d" % (id(self), self._issued)
    reply = self._transport(payload, nonce)
    if reply is None or reply.get("nonce") != nonce:
        raise StaleReply("mutant keeps the nonce check only")
    return reply.get("value")


def main(argv):
    if len(argv) == 3 and argv[1] == "--mutate":
        name = argv[2]
        if name not in MUTANTS:
            print("unknown mutant %r; one of %s" % (name, ", ".join(sorted(MUTANTS))))
            return 2
        MUTANTS[name]()
        survived = selftest(verbose=True)
        if survived:
            print("MUTANT %s SURVIVED: the self-test still passes without the mechanism, "
                  "so the test is not testing the mechanism" % name)
            return 1
        print("mutant %s killed: the self-test fails without the mechanism" % name)
        return 0
    if not selftest(verbose=True):
        print("self-test FAILED")
        return 1
    print("self-test passed: every mechanism catches its case and the case escapes without it")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
