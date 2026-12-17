import itertools

from hypothesis import given, settings
from hypothesis import strategies as st

from app.optimizer import CATEGORIES, compatible, solve


def part(pid, category, price, **extra):
    return {"id": pid, "category": category, "priceCad": price, **extra}


PARTS = [
    part("cpu-am4", "CPU", 150, performance=80, socket="AM4", tdpWatts=65),
    part("cpu-am5", "CPU", 300, performance=130, socket="AM5", tdpWatts=105),
    part("gpu-small", "GPU", 250, performance=100, tdpWatts=115, lengthMm=240),
    part("gpu-big", "GPU", 700, performance=230, tdpWatts=320, lengthMm=330),
    part("mb-am4", "MOTHERBOARD", 100, socket="AM4", ramType="DDR4", formFactor="ATX", maxRamGb=128, m2Slots=1),
    part("mb-am5", "MOTHERBOARD", 180, socket="AM5", ramType="DDR5", formFactor="ATX", maxRamGb=128, m2Slots=2),
    part("ram4", "RAM", 60, ramType="DDR4", capacityGb=16),
    part("ram5", "RAM", 100, ramType="DDR5", capacityGb=32),
    part("ssd", "STORAGE", 80, iface="NVME"),
    part("psu-500", "PSU", 60, watts=500),
    part("psu-850", "PSU", 130, watts=850),
    part("case-s", "CASE", 70, maxGpuLengthMm=300, formFactors=["ATX"]),
    part("case-l", "CASE", 110, maxGpuLengthMm=400, formFactors=["ATX"]),
]


def brute_force(budget):
    """Independent oracle: enumerate every combination and apply the rules directly."""
    best = None
    for combo in itertools.product(*[[p for p in PARTS if p["category"] == c] for c in CATEGORIES]):
        chosen = {p["category"]: p for p in combo}
        price = sum(p["priceCad"] for p in combo)
        load = 80 + chosen["CPU"]["tdpWatts"] + chosen["GPU"]["tdpWatts"]
        if price > budget or load * 1.3 > chosen["PSU"]["watts"]:
            continue
        if not all(compatible(a, b) for a, b in itertools.combinations(combo, 2)):
            continue
        key = (round(0.35 * chosen["CPU"]["performance"] + 0.65 * chosen["GPU"]["performance"], 1), -price)
        best = key if best is None or key > best else best
    return best


@settings(max_examples=40, deadline=None)
@given(st.integers(min_value=600, max_value=2000))
def test_solver_matches_exhaustive_search(budget):
    result = solve({"budget": budget, "candidates": PARTS, "alternatives": 1})
    expected = brute_force(budget)
    if expected is None:
        assert result["builds"] == []
    else:
        best = result["builds"][0]
        assert (best["score"], -best["totalCad"]) == expected


def test_alternatives_differ_and_respect_budget():
    result = solve({"budget": 1600, "candidates": PARTS, "alternatives": 3})
    pairs = [tuple(sorted(i for i in b["partIds"] if i.startswith(("cpu", "gpu")))) for b in result["builds"]]
    assert len(pairs) == len(set(pairs)) >= 2
    assert all(b["totalCad"] <= 1600 for b in result["builds"])
    scores = [b["score"] for b in result["builds"]]
    assert scores == sorted(scores, reverse=True)


def test_owned_parts_are_free_and_fixed():
    owned = [part("mine", "CPU", 0, performance=80, socket="AM4", tdpWatts=65)]
    build = solve({"budget": 900, "candidates": PARTS, "owned": owned, "alternatives": 1})["builds"][0]
    assert "mine" in build["partIds"] and "mb-am4" in build["partIds"]


def test_reports_missing_categories():
    result = solve({"budget": 5000, "candidates": [p for p in PARTS if p["category"] != "PSU"]})
    assert result["status"] == "MISSING_PARTS:PSU"


def test_size_constraint():
    build = solve({"budget": 3000, "candidates": PARTS, "maxGpuLengthMm": 260, "alternatives": 1})["builds"][0]
    assert "gpu-small" in build["partIds"]
