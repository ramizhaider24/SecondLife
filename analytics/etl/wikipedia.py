"""Extract desktop GPU and CPU specifications from Wikipedia (CC BY-SA 4.0).

Stages: extract (MediaWiki API, cached on disk) -> parse -> validate -> normalise ->
deduplicate -> diff against the previous snapshot -> load (JSON snapshot + quality report).

Usage: python -m etl.wikipedia --out data/catalog [--raw data/external/wiki] [--offline]
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import logging
import random
import re
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from pathlib import Path

import pandas as pd
from bs4 import BeautifulSoup

log = logging.getLogger("etl")

USER_AGENT = "secondlife-local-dev/0.1"
LICENSE = "CC BY-SA 4.0"
API = ("https://en.wikipedia.org/w/api.php?action=parse&page={page}"
       "&prop=text%7Crevid&redirects=1&format=json&formatversion=2&maxlag=5")

GPU_PAGES = [
    "GeForce_RTX_50_series", "GeForce_RTX_40_series", "GeForce_RTX_30_series",
    "GeForce_RTX_20_series", "GeForce_16_series", "Radeon_RX_9000_series",
    "Radeon_RX_7000_series", "Radeon_RX_6000_series", "Radeon_RX_5000_series", "Intel_Arc",
]
CPU_PAGES = ["List_of_AMD_Ryzen_processors", "List_of_Intel_Core_processors"]


# ---------------------------------------------------------------- extract
def fetch(page: str, raw: Path, offline: bool, attempts: int = 4) -> dict:
    cached = raw / f"{page}.json"
    if cached.exists():
        return json.loads(cached.read_text())["parse"]
    if offline:
        raise FileNotFoundError(f"{cached} missing and --offline set")
    for attempt in range(attempts):
        try:
            req = urllib.request.Request(API.format(page=page), headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=40) as res:
                body = res.read()
            data = json.loads(body)
            raw.mkdir(parents=True, exist_ok=True)
            cached.write_bytes(body)
            time.sleep(1.5)
            return data["parse"]
        except (urllib.error.URLError, json.JSONDecodeError, KeyError, TimeoutError) as exc:
            if attempt == attempts - 1:
                raise
            delay = 30 * (attempt + 1) + random.random() * 5
            log.warning("fetch %s failed (%s); retrying in %.0fs", page, exc, delay)
            time.sleep(delay)
    raise AssertionError("unreachable")


# ---------------------------------------------------------------- cleaning
def clean(value) -> str:
    text = "" if value is None else str(value)
    text = re.sub(r"\[[^\]]*\]", "", text)
    text = text.replace("\xa0", " ").replace("‑", "-")
    text = re.sub(r"\s+", " ", text).strip()
    return "" if text.lower() in {"nan", "?", "—", "–", "-", "—n/a", "n/a"} else text


def numbers(value) -> list[float]:
    return [float(n) for n in re.findall(r"\d+(?:\.\d+)?", clean(value).replace(",", ""))]


def first_num(value) -> float | None:
    found = numbers(value)
    return found[0] if found else None


def last_num(value) -> float | None:
    found = numbers(value)
    return found[-1] if found else None


def usd(value) -> float | None:
    match = re.search(r"\$\s?([\d,]+(?:\.\d+)?)", clean(value))
    if match:
        return float(match.group(1).replace(",", ""))
    return None


def parse_date(value) -> str | None:
    text = clean(value)
    for pattern, fmt in (
        (r"[A-Z][a-z]{2} \d{1,2}, \d{4}", "%b %d, %Y"),
        (r"[A-Z][a-z]+ \d{1,2}, \d{4}", "%B %d, %Y"),
        (r"\d{1,2} [A-Z][a-z]{2} \d{4}", "%d %b %Y"),
        (r"\d{1,2} [A-Z][a-z]+ \d{4}", "%d %B %Y"),
    ):
        match = re.search(pattern, text)
        if match:
            try:
                return datetime.strptime(match.group(0), fmt).date().isoformat()
            except ValueError:
                continue
    return None


def flat_columns(table: pd.DataFrame) -> list[str]:
    names = []
    for col in table.columns:
        parts = col if isinstance(col, tuple) else (col,)
        names.append(clean(" ".join(dict.fromkeys(str(p) for p in parts))))
    return names


def tables(html: str):
    """Yield every wikitable, tolerating malformed colspan/rowspan attributes."""
    soup = BeautifulSoup(html, "lxml")
    for sup in soup.select("sup, style"):
        sup.decompose()
    for br in soup.find_all("br"):
        br.replace_with(" ")
    for node in soup.select("table.wikitable"):
        for cell in node.find_all(["td", "th"]):
            for attr in ("colspan", "rowspan"):
                if cell.get(attr):
                    digits = re.match(r"\d+", str(cell[attr]))
                    cell[attr] = digits.group(0) if digits else "1"
        try:
            yield pd.read_html(io.StringIO(str(node)), flavor="lxml")[0]
        except (ValueError, IndexError) as exc:
            log.warning("skipped unparseable table: %s", exc)


def pick(columns: list[str], *patterns: str) -> int | None:
    for pattern in patterns:
        for index, name in enumerate(columns):
            if re.search(pattern, name, re.I):
                return index
    return None


# ---------------------------------------------------------------- GPU parsing
MOBILE = re.compile(r"laptop|mobile|max-q|\b\d{4}M\b|\b\d{4}[MS]\s|\bA\d{3}M\b|steam", re.I)


def gpu_model(raw: str) -> tuple[str, str] | None:
    """Return (brand, canonical model) for a consumer desktop GPU name."""
    name = re.sub(r"\(.*?\)", "", clean(raw)).strip()
    if MOBILE.search(name):
        return None
    patterns = [
        ("NVIDIA", r"(RTX|GTX)\s*(\d{4})\s*(Ti SUPER|Ti|SUPER)?", "GeForce {0} {1} {2}"),
        ("AMD", r"(RX)\s*(\d{4})\s*(XTX|XT|GRE)?", "Radeon {0} {1} {2}"),
        ("Intel", r"\b(Arc)?\s*([AB]\d{3})\b()", "Arc {1}"),
    ]
    for brand, pattern, template in patterns:
        match = re.search(pattern, name, re.I)
        if match:
            if brand == "Intel" and not re.search(r"arc", name, re.I):
                continue
            family, number, suffix = match.group(1) or "", match.group(2), match.group(3) or ""
            suffix = {"super": "SUPER", "ti super": "Ti SUPER", "ti": "Ti",
                      "xt": "XT", "xtx": "XTX", "gre": "GRE"}.get(suffix.lower(), suffix)
            model = template.format(family.upper(), number.upper(), suffix)
            return brand, re.sub(r"\s+", " ", model).strip()
    return None


def gpu_record(brand, model, **specs) -> dict:
    return {"category": "GPU", "brand": brand, "model": model, **specs}


def vram_options(value) -> list[float]:
    return [n for n in numbers(value) if 1 <= n <= 64] or [None]


def parse_gpu_rows(table: pd.DataFrame) -> list[dict]:
    """Layout with one product per row (NVIDIA, Intel, AMD 5000-7000)."""
    cols = flat_columns(table)
    name_col = pick(cols, r"^model", r"branding and model")
    size_col = pick(cols, r"memory size", r"memory.*\bsize\b")
    if name_col is None or size_col is None:
        return []
    launch_col = pick(cols, r"release date", r"^launch$", r"^launch(?!.*(msrp|price))")
    price_col = pick(cols, r"msrp|launch price", r"price")
    fp32_col = pick(cols, r"processing.*(fp32)", r"processing.*single")
    tdp_col = pick(cols, r"^tdp|^tbp|\btdp\b|\btbp\b")
    bw_col = pick(cols, r"memory band", r"bandwidth \(gb")
    bus_col = pick(cols, r"bus")
    tex_col = pick(cols, r"texture")
    l3_col = pick(cols, r"infinity cache$|infinity cache size")
    is_arc = any(re.search("branding", c, re.I) for c in cols)
    out = []
    for _, row in table.iterrows():
        cells = list(row)
        raw_name = clean(cells[name_col])
        if is_arc and name_col + 1 < len(cells):
            raw_name = f"Arc {clean(cells[name_col + 1])}"
        found = gpu_model(raw_name)
        if not found:
            continue
        brand, model = found

        def cell(i):
            return cells[i] if i is not None else None

        fp32 = last_num(cell(fp32_col))
        if fp32 and fp32 > 400:  # table is expressed in GFLOPS
            fp32 = fp32 / 1000
        launch = parse_date(cell(launch_col))
        price = usd(cell(price_col)) if price_col is not None else None
        if price is None and price_col is not None and re.search(r"usd", cols[price_col], re.I):
            price = first_num(cell(price_col))
        for vram in vram_options(cell(size_col)):
            out.append(gpu_record(
                brand, model, vramGb=vram, launchDate=launch, launchMsrpUsd=price,
                fp32Tflops=round(fp32, 3) if fp32 else None,
                bandwidthGbps=last_num(cell(bw_col)),
                busWidthBit=last_num(cell(bus_col)),
                textureRateGtexs=last_num(cell(tex_col)),
                tdpWatts=last_num(cell(tdp_col)),
                infinityCacheMb=first_num(cell(l3_col)),
            ))
    return out


def msrp_for(value, vram: float | None, label_is_usd: bool) -> float | None:
    """Price cell may hold one price or one per memory size: '379 (8 GB) 429 (16 GB)'."""
    text = clean(value)
    for price, size in re.findall(r"([\d,]+) \((\d+) ?GB\)", text):
        if vram is not None and float(size) == vram:
            return float(price.replace(",", ""))
    return usd(text) or (first_num(text) if label_is_usd else None)


def parse_gpu_transposed(table: pd.DataFrame, prefix: str) -> list[dict]:
    """Layout with one product per column (GeForce RTX 50, Radeon RX 9000)."""
    if table.shape[1] < 3 or table.shape[0] < 10:
        return []
    cols = flat_columns(table)
    labels = [" ".join(dict.fromkeys([clean(a), clean(b)])) for a, b in
              zip(table.iloc[:, 0], table.iloc[:, 1])]
    if not any(re.search("stream processors|cuda cores|compute units", x, re.I) for x in labels):
        return []

    def row(pattern: str):
        return next((i for i, label in enumerate(labels) if re.search(pattern, label, re.I)), None)

    def value(column: int, pattern: str):
        index = row(pattern)
        return None if index is None else table.iloc[index, column]

    price_row = row("msrp|price")
    price_is_usd = price_row is not None and "usd" in labels[price_row].lower()
    out = []
    for column in range(2, table.shape[1]):
        found = gpu_model(f"{prefix} {cols[column]}")
        if not found:
            continue
        for vram in vram_options(value(column, r"^memory size")):
            out.append(gpu_record(
                found[0], found[1], vramGb=vram,
                launchDate=parse_date(value(column, "release date")),
                launchMsrpUsd=msrp_for(value(column, "msrp|price"), vram, price_is_usd),
                fp32Tflops=last_num(value(column, r"fp16/fp32|fp32 \(tflops")),
                bandwidthGbps=last_num(value(column, r"bandwidth")),
                busWidthBit=first_num(value(column, "bus width")),
                textureRateGtexs=last_num(value(column, r"texture \(gtex")),
                tdpWatts=last_num(value(column, r"tdp|tbp")),
                infinityCacheMb=first_num(value(column, r"^cache l3")),
            ))
    return out


# ---------------------------------------------------------------- CPU parsing
AMD_CPU = re.compile(r"^(?:Ryzen ([3579]) )?(?:PRO )?(\d{4})(X3D|XT|X|GE|G|F)?$")
INTEL_CORE = re.compile(r"\b(i[3579])[- ]?(\d{4,5})(KS|KF|K|F|T)?\b")
INTEL_ULTRA = re.compile(r"\b(?:Ultra )?([579]) (2\d{2})(KF|K|F|T)?\b")


def cpu_model(brand: str, family: str, number: str) -> str | None:
    family, number = clean(family), clean(number)
    number = re.sub(r"\(.*?\)", "", number).strip()
    if brand == "AMD":
        tier = re.match(r"Ryzen ([3579])$", family)
        match = re.match(r"^(\d{4})(X3D|XT|X|GE|G|F)?$", number)
        if tier and match:
            return f"Ryzen {tier.group(1)} {number}"
        return None
    text = f"{family} {number}"
    match = INTEL_CORE.search(text)
    if match:
        return f"Core {match.group(1)}-{match.group(2)}{match.group(3) or ''}"
    if "ultra" in text.lower():
        match = INTEL_ULTRA.search(text)
        if match:
            return f"Core Ultra {match.group(1)} {match.group(2)}{match.group(3) or ''}"
    return None


def cores_threads(cells: list, columns: list[str]) -> tuple[float | None, int | None]:
    """Handle '8 (16)' cells and hybrid P/E/Total column groups."""
    pairs = {}
    for index, name in enumerate(columns):
        if re.search("cores", name, re.I):
            match = re.match(r"(\d+)\s*\((\d+)\)", clean(cells[index]))
            kind = "total" if re.search("total", name, re.I) else name.split()[-1].lower()
            pairs[kind] = ((int(match.group(1)), int(match.group(2))) if match
                           else (first_num(cells[index]), None))
    if not pairs:
        return None, None
    if "total" in pairs:
        return pairs["total"]
    if "p" in pairs:
        cores = sum(int(pairs[k][0] or 0) for k in ("p", "e") if k in pairs)
        threads = sum(pairs[k][1] or 0 for k in ("p", "e") if k in pairs)
        return cores or None, threads or None
    return next(iter(pairs.values()))


def parse_cpu_table(table: pd.DataFrame, brand: str) -> list[dict]:
    cols = flat_columns(table)
    name_col = pick(cols, r"branding", r"^processor", r"^model")
    if name_col is None or pick(cols, r"cores") is None:
        return []
    boost_col = pick(cols, r"max\.? turbo", r"clock.*boost", r"clock.*turbo", r"clock.*(pbo|pb\d)")
    base_col = pick(cols, r"clock.*base")
    l3_col = pick(cols, r"l3", r"smart cache")
    tdp_col = pick(cols, r"tdp.*base", r"base power", r"\btdp\b")
    launch_col = pick(cols, r"release date$", r"release|launch(?!.*(msrp|price))")
    price_col = pick(cols, r"msrp|price")
    socket_col = pick(cols, r"^socket")
    out = []
    for _, row in table.iterrows():
        cells = list(row)
        family = cells[name_col]
        number = cells[name_col + 1] if name_col + 1 < len(cells) else ""
        model = cpu_model(brand, family, number) or cpu_model(brand, "", family)
        if not model:
            continue

        def cell(i):
            return cells[i] if i is not None else None

        cores, threads = cores_threads(cells, cols)
        if not cores or cores > 32:
            continue
        socket = re.search(r"(LGA ?\d{4}|AM\d)", clean(cell(socket_col)))
        out.append({
            "category": "CPU", "brand": brand, "model": model,
            "cores": int(cores), "threads": threads,
            "baseClockGhz": first_num(cell(base_col)),
            "boostClockGhz": last_num(cell(boost_col)),
            "l3CacheMb": first_num(cell(l3_col)),
            "tdpWatts": first_num(cell(tdp_col)),
            "launchDate": parse_date(cell(launch_col)),
            "launchMsrpUsd": usd(cell(price_col)) if price_col is not None else None,
            "socket": socket.group(1).replace(" ", "") if socket else None,
        })
    return out


# ---------------------------------------------------------------- normalise / validate
def product_id(record: dict) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", f"{record['brand']} {record['model']}".lower()).strip("-")
    if record["category"] == "GPU" and record.get("vramGb"):
        slug += f"-{record['vramGb']:g}gb"
    return f"{record['category'].lower()}-{slug}"


RANGES = {
    "vramGb": (1, 64), "fp32Tflops": (0.3, 150), "bandwidthGbps": (20, 2000),
    "tdpWatts": (15, 650), "launchMsrpUsd": (40, 3000), "cores": (2, 32),
    "boostClockGhz": (1.5, 7), "baseClockGhz": (0.8, 6), "l3CacheMb": (2, 200),
    "textureRateGtexs": (20, 2000), "busWidthBit": (32, 512), "infinityCacheMb": (4, 256),
}


def validate(record: dict, issues: list[str]) -> dict:
    for key, (low, high) in RANGES.items():
        value = record.get(key)
        if value is not None and not low <= value <= high:
            issues.append(f"{product_id(record)}: {key}={value} outside [{low},{high}], dropped")
            record[key] = None
    return record


REQUIRED = {"GPU": ["vramGb", "tdpWatts"], "CPU": ["cores"]}


@dataclass
class Report:
    pages: dict = field(default_factory=dict)
    issues: list = field(default_factory=list)
    duplicates_merged: int = 0
    rejected: list = field(default_factory=list)


def deduplicate(records: list[dict], report: Report) -> list[dict]:
    merged: dict[str, dict] = {}
    for record in records:
        key = product_id(record)
        if key not in merged:
            merged[key] = record
            continue
        report.duplicates_merged += 1
        for name, value in record.items():
            if merged[key].get(name) is None:
                merged[key][name] = value
    out = []
    for key, record in merged.items():
        missing = [f for f in REQUIRED[record["category"]] if record.get(f) is None]
        if record["category"] == "CPU" and not (record.get("boostClockGhz") or record.get("baseClockGhz")):
            missing.append("clock speed")
        if missing:
            report.rejected.append(f"{key}: missing {', '.join(missing)}")
        else:
            out.append({"id": key, **record})
    return sorted(out, key=lambda r: r["id"])


def content_hash(record: dict) -> str:
    body = {k: v for k, v in record.items() if k not in ("source", "hash")}
    return hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()[:16]


def diff(previous: list[dict], current: list[dict]) -> dict:
    old = {r["id"]: r.get("hash") for r in previous}
    new = {r["id"]: r.get("hash") for r in current}
    return {
        "added": sorted(new.keys() - old.keys()),
        "removed": sorted(old.keys() - new.keys()),
        "changed": sorted(k for k in new.keys() & old.keys() if new[k] != old[k]),
        "unchanged": sum(1 for k in new.keys() & old.keys() if new[k] == old[k]),
    }


# ---------------------------------------------------------------- pipeline
def run(out: Path, raw: Path, offline: bool) -> dict:
    report = Report()
    records: list[dict] = []
    for page in GPU_PAGES + CPU_PAGES:
        data = fetch(page, raw, offline)
        found: list[dict] = []
        for table in tables(data["text"]):
            if page in GPU_PAGES:
                found += parse_gpu_rows(table) or parse_gpu_transposed(
                    table, "RTX" if "RTX" in page else "RX")
            else:
                found += parse_cpu_table(table, "AMD" if "AMD" in page else "Intel")
        source = {
            "name": "Wikipedia", "page": page, "revision": data["revid"], "license": LICENSE,
            "url": f"https://en.wikipedia.org/w/index.php?title={page}&oldid={data['revid']}",
            "retrieved": date.fromtimestamp((raw / f"{page}.json").stat().st_mtime).isoformat(),
        }
        for record in found:
            record["source"] = source
        report.pages[page] = {"revision": data["revid"], "rows": len(found)}
        if not found:
            report.issues.append(f"{page}: no rows extracted (layout changed?)")
        records += found

    products = deduplicate([validate(r, report.issues) for r in records], report)
    for product in products:
        product["hash"] = content_hash(product)

    out.mkdir(parents=True, exist_ok=True)
    snapshot = out / "products.json"
    previous = json.loads(snapshot.read_text())["products"] if snapshot.exists() else []
    changes = diff(previous, products)
    snapshot.write_text(json.dumps({
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "license": LICENSE, "attribution": "Wikipedia contributors",
        "products": products,
    }, indent=1) + "\n")
    counts: dict[str, int] = {}
    for product in products:
        key = f"{product['category']}:{product['brand']}"
        counts[key] = counts.get(key, 0) + 1
    completeness = {
        category: {
            name: round(sum(p.get(name) is not None for p in group) / len(group), 3)
            for name in ("launchDate", "launchMsrpUsd", "tdpWatts",
                         "fp32Tflops" if category == "GPU" else "boostClockGhz")
        }
        for category in ("GPU", "CPU")
        if (group := [p for p in products if p["category"] == category])
    }
    quality = {
        "products": len(products), "byCategoryBrand": counts, "completeness": completeness,
        "pages": report.pages, "duplicatesMerged": report.duplicates_merged,
        "rejected": report.rejected, "validationIssues": report.issues, "changes": changes,
    }
    (out / "quality-report.json").write_text(json.dumps(quality, indent=1) + "\n")
    return quality


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("data/catalog"))
    parser.add_argument("--raw", type=Path, default=Path("data/external/wiki"))
    parser.add_argument("--offline", action="store_true")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    quality = run(args.out, args.raw, args.offline)
    print(json.dumps({k: quality[k] for k in
                      ("products", "byCategoryBrand", "completeness", "duplicatesMerged")}, indent=1))


if __name__ == "__main__":
    main()
