"""Completed Canadian sales from "GCSurplus - What has Sold" (Open Government Licence - Canada).

The published files include names, e-mail addresses, phone numbers and street addresses of staff.
Only the lot title, price, closing date and province are read; nothing else is kept.
Only single-item lots of electronics are accepted. Product matching happens in the application.

    python -m etl.gcsurplus data/market            (downloads)
    python -m etl.gcsurplus data/market DIR_OF_CSV (uses files already downloaded)
"""
from __future__ import annotations

import collections
import csv
import datetime
import hashlib
import io
import json
import re
import time
import sys
import urllib.request
import zipfile
from pathlib import Path

LICENSE = "Open Government Licence - Canada"
# Sales older than this say little about today's used prices; the published snapshot starts here.
SINCE = "2023-01-01"
PAGE = "https://open.canada.ca/data/en/dataset/1a09c5c1-3554-4b70-9e53-6322a72ec7d4"
API = "https://open.canada.ca/data/api/3/action/package_show?id=1a09c5c1-3554-4b70-9e53-6322a72ec7d4"

ELECTRONICS = re.compile(
    r"iphone|pixel \d|galaxy (s|note|z)\d*|latitude|thinkpad|elitebook|probook|macbook|imac|optiplex|"
    r"elitedesk|prodesk|thinkcentre|thinkstation|precision|playstation|xbox|nintendo switch|steam deck|"
    r"geforce|radeon|\brtx\b|\bgtx\b|ryzen|core i[3579]|\bmonitor\b|\bssd\b|laptop|graphics card", re.I)
# Anything that signals an accessory, a bundle or several items: one price must mean one product.
NOT_ONE_PRODUCT = re.compile(
    r"^\s*\d+\s*(x\b|[A-Za-z])|\blots?\b|assorted|various|\bsets?\b|\bpairs?\b|bundle|\bcases?\b|cover|protector|"
    r"\bbags?\b|sleeve|charger|charging|cables?|\bdock|\bstands?\b|holder|grips?\b|\bcaps\b|adapters?|"
    r"ring fit|joy.?con|\bparts\b|keyboard|\bmount|\bskin|\bgames?\b|controller|\barm\b|tires?\b|snowmobile|ski|\band\b|\+|"
    r"\bwith\b.*\b(monitor|printer|dock)|desk\b|chair|projector|\bcarts?\b|backpack|strap|watch band", re.I)
BUSINESS = re.compile(
    r"\b(dell (?:latitude|optiplex|precision)|lenovo (?:thinkpad|thinkcentre|thinkstation)|"
    r"hp (?:elitebook|probook|elitedesk|prodesk|zbook))\s+((?:[A-Z]{1,2}\d{1,3}[a-z]?|\d{3,4}[a-z]?)(?:\s+G\d)?)\b",
    re.I)


def title_of(description: str) -> str:
    text = " ".join(description.split())
    half = len(text) // 2
    if len(text) % 2 == 0 and text[:half] == text[half:]:
        text = text[:half]
    return text


def lot_quantity(items: str) -> int:
    found = re.search(r"Quantity:\s*(\d+)\s*\(", items or "")
    return int(found.group(1)) if found else 1


def rows(text: str):
    csv.field_size_limit(10**7)
    for row in csv.DictReader(io.StringIO(text)):
        title = title_of(row.get("LOT_DESC") or "")
        if not title or len(title) > 120 or "@" in title or re.search(r"\d{3}[-.\s]\d{3}[-.\s]\d{4}", title):
            continue
        if not ELECTRONICS.search(title) or NOT_ONE_PRODUCT.search(title) or lot_quantity(row.get("LOT_ITEMS")) != 1:
            continue
        try:
            price = round(float(row["SOLD_AMT"]), 2)
            date = datetime.date.fromisoformat(row["CLOSING_DT"].strip()[:10])
        except (KeyError, ValueError):
            continue
        if not 5 <= price <= 20000:
            continue
        province = (row.get("ASSET_LOC_PROV") or "").strip().upper()
        yield {"title": title, "price": price, "date": date.isoformat(),
               "region": province if re.fullmatch(r"[A-Z]{2}", province) else None}


def business_products(lots: list[dict]) -> list[dict]:
    """Identity-only products for business computers that appear in sales. No specifications are invented."""
    found: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    for lot in lots:
        for brand_line, model in BUSINESS.findall(lot["title"]):
            brand, line = brand_line.split(maxsplit=1)
            brand = {"dell": "Dell", "lenovo": "Lenovo", "hp": "HP"}[brand.lower()]
            line = {"optiplex": "OptiPlex", "thinkpad": "ThinkPad", "thinkcentre": "ThinkCentre",
                    "thinkstation": "ThinkStation", "elitebook": "EliteBook", "probook": "ProBook",
                    "elitedesk": "EliteDesk", "prodesk": "ProDesk", "zbook": "ZBook"}.get(line.lower(), line.title())
            category = "LAPTOP" if line in ("Latitude", "ThinkPad", "EliteBook", "ProBook", "ZBook") else "DESKTOP"
            name = f"{line} {' '.join(model.upper().split())}"
            found[brand + "|" + name][category] += 1
    out = []
    for key, categories in sorted(found.items()):
        brand, model = key.split("|")
        category = categories.most_common(1)[0][0]
        slug = re.sub(r"[^a-z0-9]+", "-", f"{brand} {model}".lower())
        out.append({"id": f"{category.lower()}-{slug}", "category": category, "brand": brand, "model": model,
                    "identityOnly": True})
    return out


def download(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "SecondLife-ETL/1.0 (open data client)"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=300) as response:
                return response.read()
        except OSError:
            if attempt == 3:
                raise
            time.sleep(15 * (attempt + 1))  # the server may refuse repeated downloads; back off rather than hammer it
    raise AssertionError("unreachable")


def texts(folder: str | None):
    if folder:
        for path in sorted(Path(folder).rglob("*.csv")):
            yield path.name, path.read_text("utf-8-sig", errors="replace")
        return
    resources = json.loads(download(API))["result"]["resources"]
    for resource in resources:
        period_end = re.search(r"--(\d{4}-\d{2}-\d{2})-eng\.zip$", resource["url"])
        # Skip files that end before SINCE: fewer downloads from a public server, and the rows would be dropped anyway.
        if period_end and period_end.group(1) >= SINCE:
            with zipfile.ZipFile(io.BytesIO(download(resource["url"]))) as archive:
                for name in archive.namelist():
                    if name.endswith(".csv"):
                        yield name, archive.read(name).decode("utf-8-sig", errors="replace")


def main(out: str, folder: str | None = None) -> None:
    lots, files = {}, []
    for name, text in texts(folder):
        files.append(name)
        for lot in rows(text):
            key = hashlib.sha256("|".join(map(str, lot.values())).encode()).hexdigest()[:20]
            # Identical title, price, date and province may be two real identical lots; keep both, numbered.
            serial = 0
            while f"{key}-{serial}" in lots:
                serial += 1
            lots[f"{key}-{serial}"] = dict(lot, id=f"gcs-{key}-{serial}")
    ordered = sorted((l for l in lots.values() if l["date"] >= SINCE), key=lambda l: (l["date"], l["id"]))
    source = {"name": "GCSurplus - What has Sold", "license": LICENSE, "url": PAGE, "files": files,
              "retrieved": datetime.date.today().isoformat(),
              "coverage": [ordered[0]["date"], ordered[-1]["date"]] if ordered else []}
    Path(out).mkdir(parents=True, exist_ok=True)
    Path(out, "gcsurplus.json").write_text(
        '{"source":%s,"lots":[\n%s\n]}\n' % (json.dumps(source), ",\n".join(
            json.dumps(l, separators=(",", ":"), ensure_ascii=False) for l in ordered)))
    products = business_products(ordered)
    Path(out, "business-products.json").write_text(json.dumps(
        {"license": LICENSE, "source": source, "products": products}, separators=(",", ":")))
    print(len(ordered), "lots;", len(products), "business models;", source["coverage"])


if __name__ == "__main__":
    main(*sys.argv[1:])
