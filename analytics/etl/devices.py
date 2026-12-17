"""Phone and console specifications from Wikipedia infoboxes (CC BY-SA 4.0).

The list of pages and the variant names are maintained here; release dates and storage options are
read from each page's infobox, with the revision recorded. A variant whose data cannot be read is
skipped and reported.

    python -m etl.devices data/catalog
"""
from __future__ import annotations

import datetime
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://en.wikipedia.org/w/api.php"
# page title -> (category, brand, [variant names])
PHONES = {
    **{f"iPhone {n}": ("Apple", [f"iPhone {n}"]) for n in (11, 12, 13, 14, 15, 16, 17)},
    **{f"iPhone {n} Pro": ("Apple", [f"iPhone {n} Pro", f"iPhone {n} Pro Max"]) for n in (11, 12, 13, 14, 15, 16, 17)},
    "iPhone XR": ("Apple", ["iPhone XR"]),
    "iPhone SE (2nd generation)": ("Apple", ["iPhone SE (2nd generation)"]),
    "iPhone SE (3rd generation)": ("Apple", ["iPhone SE (3rd generation)"]),
    **{f"Pixel {n}": ("Google", [f"Pixel {n}", f"Pixel {n} Pro"]) for n in (6, 7, 8, 9)},
    **{f"Pixel {n}a": ("Google", [f"Pixel {n}a"]) for n in (6, 7, 8)},
    **{f"Samsung Galaxy S{n}": ("Samsung", [f"Galaxy S{n}", f"Galaxy S{n}+"]) for n in (21, 22, 23, 24, 25)},
}
CONSOLES = {
    "PlayStation 4": ("Sony", ["PlayStation 4", "PlayStation 4 Pro"]),
    "PlayStation 5": ("Sony", ["PlayStation 5", "PlayStation 5 Digital Edition", "PlayStation 5 Pro"]),
    "Xbox One": ("Microsoft", ["Xbox One", "Xbox One S", "Xbox One X"]),
    "Xbox Series X and Series S": ("Microsoft", ["Xbox Series X", "Xbox Series S"]),
    "Nintendo Switch": ("Nintendo", ["Switch", "Switch Lite", "Switch OLED"]),
    "Nintendo Switch 2": ("Nintendo", ["Switch 2"]),
    "Steam Deck": ("Valve", ["Steam Deck"]),
}
MONTHS = {m: i + 1 for i, m in enumerate(
    "january february march april may june july august september october november december".split())}


def field(wikitext: str, name: str) -> str:
    """The raw value of one infobox parameter."""
    found = re.search(rf"^\s*\|\s*{name}\s*=(.*?)(?=^\s*\|\s*[a-z_ 0-9]+\s*=|^\}}\}})", wikitext, re.I | re.M | re.S)
    if not found:
        return ""
    value = re.sub(r"<ref[^>]*/>|<ref[^>]*>.*?</ref>|<!--.*?-->", " ", found.group(1), flags=re.S)
    return value.strip()


def storage_options(wikitext: str) -> list[int]:
    value = re.sub(r"\{\{efn[^{}]*\}\}", " ", field(wikitext, "storage"))
    value = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", value)
    sizes = set()
    for match in re.finditer(r"((?:\d+\s*(?:,\s*(?:and\s|or\s)?|/|\bor\b|\band\b|&)\s*)*\d+)\s*(?:&nbsp;|\{\{nbsp\}\}|\s|\|)*(GB|TB)",
                             value.replace("{{nowrap|", ""), re.I):
        unit = 1024 if match.group(2).upper() == "TB" else 1
        sizes.update(int(n) * unit for n in re.findall(r"\d+", match.group(1)))
    return sorted(s for s in sizes if s in (16, 32, 64, 128, 256, 512, 1024, 2048))


def release_date(wikitext: str) -> str | None:
    value = field(wikitext, "released") or field(wikitext, "releasedate") or field(wikitext, "release_date")
    found = re.search(r"\{\{[Ss]tart date[^|}]*\|(\d{4})\|(\d{1,2})\|(\d{1,2})", value)
    if found:
        return datetime.date(*map(int, found.groups())).isoformat()
    found = re.search(r"(January|February|March|April|May|June|July|August|September|October|November|December)"
                      r"\s+(\d{1,2}),\s*(\d{4})", value)
    if found:
        return datetime.date(int(found.group(3)), MONTHS[found.group(1).lower()], int(found.group(2))).isoformat()
    found = re.search(r"(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|"
                      r"December)\s+(\d{4})", value)
    if found:
        return datetime.date(int(found.group(3)), MONTHS[found.group(2).lower()], int(found.group(1))).isoformat()
    return None


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower().replace("+", " plus")).strip("-")


def records(category: str, brand: str, variants: list[str], wikitext: str, source: dict) -> list[dict]:
    launch = release_date(wikitext)
    out = []
    for name in variants:
        if category == "SMARTPHONE":
            for size in storage_options(wikitext):
                label = f"{size // 1024} TB" if size >= 1024 else f"{size} GB"
                out.append({"id": f"smartphone-{slug(brand + ' ' + name)}-{size}gb", "category": category,
                            "brand": brand, "model": f"{name} {label}", "family": name, "storageGb": size,
                            "launchDate": launch, "source": source})
        else:
            # One page covers several revisions with different dates, so only the original is dated.
            out.append({"id": f"console-{slug(brand + ' ' + name)}", "category": category, "brand": brand,
                        "model": name, "launchDate": launch if name == variants[0] else None, "source": source})
    return out


def fetch(titles: list[str]) -> dict[str, tuple[str, int]]:
    """All pages in as few requests as the API allows (50 titles each), honouring Retry-After."""
    out: dict[str, tuple[str, int]] = {}
    for start in range(0, len(titles), 50):
        batch = titles[start:start + 50]
        query = urllib.parse.urlencode({"action": "query", "prop": "revisions", "rvprop": "content|ids",
                                        "rvslots": "main", "titles": "|".join(batch), "redirects": 1,
                                        "format": "json", "formatversion": 2, "maxlag": 5})
        request = urllib.request.Request(API, data=query.encode(),
                                         headers={"User-Agent": "SecondLife-ETL/1.0 (educational project)"})
        for attempt in range(5):
            try:
                with urllib.request.urlopen(request, timeout=120) as response:
                    body = json.load(response)["query"]
                break
            except urllib.error.HTTPError as error:
                if error.code not in (429, 503) or attempt == 4:
                    raise
                time.sleep(int(error.headers.get("Retry-After") or 30))
        renamed = {r["to"]: r["from"] for r in body.get("normalized", []) + body.get("redirects", [])}
        for page in body["pages"]:
            if "revisions" in page:
                revision = page["revisions"][0]
                out[renamed.get(page["title"], page["title"])] = (revision["slots"]["main"]["content"],
                                                                   revision["revid"])
    return out


def main(out: str) -> None:
    today = datetime.date.today().isoformat()
    products, skipped = [], []
    fetched = fetch([*PHONES, *CONSOLES])
    for category, pages in (("SMARTPHONE", PHONES), ("CONSOLE", CONSOLES)):
        for title, (brand, variants) in pages.items():
            if title not in fetched:
                skipped.append(f"{title}: page not found")
                continue
            text, revision = fetched[title]
            source = {"name": "Wikipedia", "license": "CC BY-SA 4.0", "revision": revision, "retrieved": today,
                      "url": "https://en.wikipedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_"))}
            made = records(category, brand, variants, text, source)
            if not made:
                skipped.append(f"{title}: no storage options read")
            products.extend(made)
    unique = list({p["id"]: p for p in products}.values())
    Path(out, "devices.json").write_text(json.dumps(
        {"license": "CC BY-SA 4.0", "products": unique, "skipped": skipped}, indent=1))
    print(len(unique), "devices; skipped:", skipped)


if __name__ == "__main__":
    main(sys.argv[1])
