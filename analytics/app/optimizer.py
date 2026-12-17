"""Budget PC builder as a 0/1 constraint problem solved with OR-Tools CP-SAT."""
from __future__ import annotations

import math
import time

from ortools.sat.python import cp_model

CATEGORIES = ["CPU", "GPU", "MOTHERBOARD", "RAM", "STORAGE", "PSU", "CASE"]
BASE_SYSTEM_WATTS = 80


def compatible(a: dict, b: dict) -> bool:
    """Pairwise hard rules. Missing data is not excluded here; the rule engine reports it as unknown."""
    pair = {a["category"]: a, b["category"]: b}

    def known(*values) -> bool:
        return all(v is not None for v in values)

    if "CPU" in pair and "MOTHERBOARD" in pair:
        cpu, board = pair["CPU"].get("socket"), pair["MOTHERBOARD"].get("socket")
        return not known(cpu, board) or cpu.upper() == board.upper()
    if "RAM" in pair and "MOTHERBOARD" in pair:
        ram, board = pair["RAM"], pair["MOTHERBOARD"]
        if known(ram.get("ramType"), board.get("ramType")) and ram["ramType"] != board["ramType"]:
            return False
        return not known(ram.get("capacityGb"), board.get("maxRamGb")) or ram["capacityGb"] <= board["maxRamGb"]
    if "GPU" in pair and "CASE" in pair:
        length, limit = pair["GPU"].get("lengthMm"), pair["CASE"].get("maxGpuLengthMm")
        return not known(length, limit) or length <= limit
    if "MOTHERBOARD" in pair and "CASE" in pair:
        form, supported = pair["MOTHERBOARD"].get("formFactor"), pair["CASE"].get("formFactors")
        return not known(form, supported) or form.upper() in [f.upper() for f in supported]
    if "STORAGE" in pair and "MOTHERBOARD" in pair:
        iface, board = pair["STORAGE"].get("iface"), pair["MOTHERBOARD"]
        slots = board.get("m2Slots") if (iface or "").upper() == "NVME" else board.get("sataPorts")
        return not known(iface, slots) or slots > 0
    return True


def solve(problem: dict, time_limit_s: float = 8.0) -> dict:
    started = time.perf_counter()
    owned = problem.get("owned") or []
    owned_categories = {p["category"] for p in owned}
    parts = [dict(p, cost=0, owned=True) for p in owned]
    for candidate in problem.get("candidates") or []:
        if candidate["category"] not in owned_categories:
            parts.append(dict(candidate, cost=round(candidate["priceCad"] * 100), owned=False))

    limits = [
        ("RAM", "capacityGb", problem.get("minimumRamGb"), lambda v, lim: v >= lim),
        ("PSU", "watts", problem.get("maxPsuWatts"), lambda v, lim: v <= lim),
        ("GPU", "lengthMm", problem.get("maxGpuLengthMm"), lambda v, lim: v <= lim),
        ("GPU", "performance", problem.get("minimumGpuIndex"), lambda v, lim: v >= lim),
    ]
    for category, key, limit, accepts in limits:
        if limit is not None:
            parts = [p for p in parts if p["owned"] or p["category"] != category
                     or p.get(key) is None or accepts(p[key], limit)]

    missing = [c for c in CATEGORIES if not any(p["category"] == c for p in parts)]
    if missing:
        return _result("MISSING_PARTS:" + ",".join(missing), [], started)

    model = cp_model.CpModel()
    chosen = [model.new_bool_var(f"x{i}") for i in range(len(parts))]
    for category in CATEGORIES:
        model.add_exactly_one(chosen[i] for i, p in enumerate(parts) if p["category"] == category)
    for i, a in enumerate(parts):
        for j in range(i + 1, len(parts)):
            if parts[j]["category"] != a["category"] and not compatible(a, parts[j]):
                model.add_bool_or([chosen[i].negated(), chosen[j].negated()])

    cost = sum(p["cost"] * chosen[i] for i, p in enumerate(parts))
    model.add(cost <= math.floor(problem["budget"] * 100))

    # 13 * load <= 10 * watts keeps the 30% headroom in integer arithmetic.
    load = BASE_SYSTEM_WATTS + sum((p.get("tdpWatts") or 0) * chosen[i]
                                   for i, p in enumerate(parts) if p["category"] in ("CPU", "GPU"))
    watts = sum((p.get("watts") or 10_000) * chosen[i] for i, p in enumerate(parts) if p["category"] == "PSU")
    model.add(13 * load <= 10 * watts)

    cpu_weight = problem.get("cpuWeight", 0.35)
    weights = {"CPU": cpu_weight, "GPU": 1 - cpu_weight}
    performance = sum(round((p.get("performance") or 0) * weights[p["category"]] * 10) * chosen[i]
                      for i, p in enumerate(parts) if p["category"] in weights)
    # Performance first (0.1 index points outweigh any price difference), then lower cost.
    model.maximize(performance * 10_000_000 - cost)

    builds = []
    status_name = "INFEASIBLE"
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = time_limit_s / max(1, problem.get("alternatives", 3))
    solver.parameters.num_workers = 8
    for _ in range(problem.get("alternatives", 3)):
        status = solver.solve(model)
        if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            if not builds:
                status_name = solver.status_name(status)
            break
        picked = [i for i, v in enumerate(chosen) if solver.value(v)]
        if not builds:
            status_name = solver.status_name(status)
        score = sum((parts[i].get("performance") or 0) * weights[parts[i]["category"]]
                    for i in picked if parts[i]["category"] in weights)
        builds.append({"partIds": [parts[i]["id"] for i in picked],
                       "totalCad": sum(parts[i]["cost"] for i in picked) / 100,
                       "score": round(score, 1)})
        # The next alternative must differ in the processor or the graphics card.
        headline = [chosen[i] for i in picked if parts[i]["category"] in ("CPU", "GPU")]
        model.add_bool_or([v.negated() for v in headline])
    return _result(status_name, builds, started)


def _result(status: str, builds: list, started: float) -> dict:
    return {"status": status, "builds": builds, "solveMillis": round((time.perf_counter() - started) * 1000)}
