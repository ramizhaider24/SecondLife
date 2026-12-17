"""Hardware specifications from BuildCores OpenDB (CC BY-NC-SA 4.0: non-commercial use only).

Reads a local checkout of the repository at a known commit. Records missing the fields that
compatibility or identification need are rejected and counted, never filled in.

    python -m etl.opendb path/to/buildcores-open-db data/catalog
"""
from __future__ import annotations

import collections
import datetime
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

LICENSE = "CC BY-NC-SA 4.0"
REPO = "https://github.com/buildcores/buildcores-open-db"


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:80]


def socket(value: str | None) -> str | None:
    return re.sub(r"[\s-]+", "", value).upper().replace("LGA", "LGA") if value else None


def form_factor(value: str | None) -> str | None:
    if not value:
        return None
    v = value.strip().lower().replace("-", " ")
    table = {"atx": "ATX", "micro atx": "mATX", "matx": "mATX", "mini itx": "ITX", "itx": "ITX",
             "eatx": "E-ATX", "e atx": "E-ATX", "extended atx": "E-ATX", "xl atx": "XL-ATX"}
    return table.get(v, value.strip())


def number(value):
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) and value > 0 else None


def name_capacity_gb(name: str) -> set[int]:
    return {int(float(n) * (1000 if u.lower() == "tb" else 1))
            for n, u in re.findall(r"(\d+(?:\.\d+)?)\s?(TB|GB)\b", name, re.I)}


def motherboard(d):
    memory = d.get("memory") or {}
    spec = {"socket": socket(d.get("socket")), "chipset": re.sub(r"^(Intel|AMD)\s+", "", d.get("chipset") or "") or None,
            "ramType": memory.get("ram_type"), "maxRamGb": number(memory.get("max")),
            "formFactor": form_factor(d.get("form_factor")),
            "m2Slots": len([s for s in d.get("m2_slots") or [] if s.get("key", "M") != "E"]),
            "sataPorts": (d.get("storage_devices") or {}).get("sata_6_gb_s")}
    return spec if spec["socket"] and spec["formFactor"] else None


def ram(d):
    if "SO-DIMM" in (d.get("form_factor") or "") or d.get("registered") == "Registered":
        return None
    spec = {"ramType": d.get("ram_type"), "capacityGb": number(d.get("capacity")), "speedMts": number(d.get("speed")),
            "modules": number((d.get("modules") or {}).get("quantity")), "casLatency": number(d.get("cas_latency"))}
    return spec if spec["ramType"] and spec["capacityGb"] else None


def storage(d):
    if (d.get("storage_type") or "").upper() != "SSD":
        return None
    capacity, interface = number(d.get("capacity")), d.get("interface") or ""
    stated = name_capacity_gb((d.get("metadata") or {}).get("name", ""))
    if not capacity or (stated and not any(abs(capacity - s) <= s * 0.07 for s in stated)):
        return None
    iface = "NVME" if d.get("nvme") else "SATA" if "SATA" in interface.upper() else None
    return {"capacityGb": capacity, "iface": iface, "formFactor": d.get("form_factor")} if iface else None


def psu(d):
    watts = number(d.get("wattage"))
    return {"watts": watts, "formFactor": d.get("form_factor"), "efficiency": d.get("efficiency_rating"),
            "modular": d.get("modular")} if watts and watts <= 3000 else None


def case(d):
    supported = [form_factor(f) for f in d.get("supported_motherboard_form_factors") or []]
    return {"formFactors": supported, "maxGpuLengthMm": number(d.get("max_video_card_length")),
            "maxCoolerHeightMm": number(d.get("max_cpu_cooler_height"))} if supported else None


def cooler(d):
    sockets = [socket(s) for s in d.get("cpu_sockets") or []]
    return {"sockets": sockets, "heightMm": number(d.get("height")), "radiatorMm": number(d.get("radiator_size")),
            "waterCooled": d.get("water_cooled")} if sockets else None


def monitor(d):
    res = d.get("resolution") or {}
    size = number(d.get("screen_size"))
    if not size or not res.get("horizontalRes"):
        return None
    return {"screenInches": size, "resolution": f"{res['horizontalRes']}x{res.get('verticalRes')}",
            "refreshHz": number(d.get("refresh_rate")), "panel": d.get("panel_type") or None}


def laptop(d):
    out = {"weightGrams": number(d.get("weight"))}
    for key in ("screen_size", "cpu", "memory_capacity", "storage_capacity"):
        if isinstance(d.get(key), (int, float, str)):
            out[key] = d[key]
    return out


KINDS = {"Motherboard": ("MOTHERBOARD", motherboard), "RAM": ("RAM", ram), "Storage": ("STORAGE", storage),
         "PSU": ("PSU", psu), "PCCase": ("CASE", case), "CPUCooler": ("COOLER", cooler),
         "Monitor": ("MONITOR", monitor), "Laptop": ("LAPTOP", laptop), "PrebuiltDesktop": ("DESKTOP", laptop)}


def convert(folder: str, raw: dict) -> dict | None:
    category, extract = KINDS[folder]
    meta = raw.get("metadata") or {}
    name, brand = (meta.get("name") or "").strip(), (meta.get("manufacturer") or "").strip()
    spec = extract(raw)
    if not name or not brand or spec is None:
        return None
    model = name[len(brand):].strip() if name.lower().startswith(brand.lower()) else name
    mpns = sorted({i["value"] for i in (raw.get("identifiers") or {}).get("identifiers", [])
                   if i.get("type") == "mpn" and 5 <= len(i.get("value", "")) <= 30})[:4]
    spec = {k: v for k, v in spec.items() if v is not None and v != ""}
    record = {"id": f"{category.lower()}-{slug(brand + ' ' + model)}", "category": category, "brand": brand,
              "model": model, **spec, "mpns": mpns, "ref": f"open-db/{folder}/{raw['opendb_id']}.json"}
    if meta.get("releaseYear"):
        record["releaseYear"] = meta["releaseYear"]
    return record


def build(root: Path):
    records, seen, report = [], set(), {}
    for folder, (category, _) in KINDS.items():
        counts = collections.Counter()
        for path in sorted((root / "open-db" / folder).glob("*.json")):
            counts["read"] += 1
            try:
                record = convert(folder, json.loads(path.read_text()))
            except (ValueError, KeyError, TypeError, AttributeError):
                record = None
            if record is None:
                counts["rejectedIncomplete"] += 1
            elif record["id"] in seen:
                counts["rejectedDuplicate"] += 1
            else:
                seen.add(record["id"])
                record["hash"] = hashlib.sha256(json.dumps(record, sort_keys=True).encode()).hexdigest()[:16]
                records.append(record)
                counts["accepted"] += 1
        report[category] = dict(counts)
    return records, report


def main(source: str, out: str) -> None:
    root = Path(source)
    commit, committed = subprocess.run(["git", "-C", source, "log", "-1", "--format=%H %cs"],
                                       capture_output=True, text=True, check=True).stdout.split()
    records, report = build(root)
    provenance = {"name": "BuildCores OpenDB", "license": LICENSE, "url": REPO, "revision": commit,
                  "sourceDate": committed,
                  "retrieved": datetime.date.today().isoformat()}
    lines = ",\n".join(json.dumps(r, separators=(",", ":"), ensure_ascii=False) for r in records)
    Path(out, "hardware.json").write_text(
        '{"license":"%s","source":%s,"products":[\n%s\n]}\n' % (LICENSE, json.dumps(provenance), lines))
    Path(out, "hardware-quality.json").write_text(json.dumps({"source": provenance, "categories": report}, indent=1))
    print(json.dumps(report))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
