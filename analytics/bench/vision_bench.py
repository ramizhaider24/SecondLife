"""Reproducible duplicate-detection evaluation and CPU inference benchmark.

The test set is SYNTHETIC (procedurally generated images with fixed seeds), so accuracy figures
describe robustness to the listed transformations, not performance on real photographs.

Usage: python -m bench.vision_bench --out /reports
"""
from __future__ import annotations

import argparse
import io
import json
import multiprocessing
import os
import platform
import resource
import statistics
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

from app import vision

HASH_THRESHOLDS = [4, 6, 8, 10, 12, 14]
COSINE_THRESHOLDS = [0.80, 0.85, 0.88, 0.90, 0.93, 0.95]


def scene(seed: int) -> Image.Image:
    """A textured background with overlapping shapes, loosely like a photo of an object."""
    rng = np.random.default_rng(seed)
    height, width = 600, 800
    ramp = np.linspace(0, 1, width)[None, :, None]
    left, right = rng.integers(0, 255, 3), rng.integers(0, 255, 3)
    noise = rng.normal(0, 12, (height, width, 3))
    base = np.clip(left * (1 - ramp) + right * ramp + noise, 0, 255).astype(np.uint8)
    image = Image.fromarray(np.broadcast_to(base, (height, width, 3)).copy())
    draw = ImageDraw.Draw(image)
    for _ in range(int(rng.integers(5, 25))):
        x, y = int(rng.integers(0, 700)), int(rng.integers(0, 500))
        w, h = (int(v) for v in rng.integers(30, 320, 2))
        colour = tuple(int(v) for v in rng.integers(0, 255, 3))
        kind = int(rng.integers(0, 3))
        if kind == 0:
            draw.rectangle([x, y, x + w, y + h], fill=colour)
        elif kind == 1:
            draw.ellipse([x, y, x + w, y + h], fill=colour)
        else:
            draw.line([x, y, x + w, y + h], fill=colour, width=int(rng.integers(3, 30)))
    return image


def jpeg(image: Image.Image, quality: int) -> Image.Image:
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=quality)
    return Image.open(io.BytesIO(buffer.getvalue())).convert("RGB")


def crop(image: Image.Image, fraction: float) -> Image.Image:
    dx, dy = int(image.width * fraction), int(image.height * fraction)
    return image.crop((dx, dy, image.width - dx, image.height - dy))


def watermark(image: Image.Image) -> Image.Image:
    out = image.copy()
    ImageDraw.Draw(out).rectangle([520, 520, 790, 590], fill=(255, 255, 255))
    return out


TRANSFORMS = {
    "jpeg_q30": lambda i: jpeg(i, 30),
    "resize_50": lambda i: i.resize((i.width // 2, i.height // 2)),
    "brightness_+25": lambda i: ImageEnhance.Brightness(i).enhance(1.25),
    "crop_5": lambda i: crop(i, 0.05),
    "crop_12": lambda i: crop(i, 0.12),
    "rotate_4deg": lambda i: i.rotate(4, resample=Image.Resampling.BILINEAR, fillcolor=(0, 0, 0)),
    "watermark": watermark,
}


def hamming(a: str, b: str) -> int:
    return bin(int(a, 16) ^ int(b, 16)).count("1")


def evaluate(count: int) -> dict:
    originals = [scene(seed) for seed in range(count)]
    hashes = [vision.phash(i) for i in originals]
    vectors = vision.embedder().embed(originals)
    positives: dict[str, list[tuple[int, float]]] = {}
    for name, transform in TRANSFORMS.items():
        changed = [transform(i) for i in originals]
        others = vision.embedder().embed(changed)
        positives[name] = [(hamming(hashes[k], vision.phash(changed[k])), float(vectors[k] @ others[k]))
                           for k in range(count)]
    negatives = [(hamming(hashes[a], hashes[b]), float(vectors[a] @ vectors[b]))
                 for a in range(count) for b in range(a + 1, count)]

    def rates(rule) -> dict:
        return {"recall": {n: round(sum(map(rule, p)) / len(p), 3) for n, p in positives.items()},
                "overallRecall": round(sum(rule(x) for p in positives.values() for x in p)
                                       / sum(len(p) for p in positives.values()), 3),
                "falsePositiveRate": round(sum(map(rule, negatives)) / len(negatives), 5)}

    return {
        "originals": count, "transforms": list(TRANSFORMS), "negativePairs": len(negatives),
        "phash": {str(t): rates(lambda x, t=t: x[0] <= t) for t in HASH_THRESHOLDS},
        "embedding": {str(t): rates(lambda x, t=t: x[1] >= t) for t in COSINE_THRESHOLDS},
        "combined_hash10_or_cos93": rates(lambda x: x[0] <= 10 or x[1] >= 0.93),
    }


def percentiles(samples: list[float]) -> dict:
    ordered = sorted(samples)
    pick = lambda q: round(ordered[min(len(ordered) - 1, int(q * len(ordered)))], 2)
    return {"p50": pick(0.5), "p95": pick(0.95), "mean": round(statistics.fmean(ordered), 2)}


def timed(function, repeats: int) -> dict:
    samples = []
    for _ in range(repeats):
        started = time.perf_counter()
        function()
        samples.append((time.perf_counter() - started) * 1000)
    return percentiles(samples)


def _hash_one(seed: int) -> str:
    return vision.phash(scene(seed))


def latency() -> dict:
    image = scene(1)
    model = vision.embedder()
    model.embed([image])  # warm up
    out = {"phashMs": timed(lambda: vision.phash(image), 100),
           "qualityMs": timed(lambda: vision.quality(image), 100),
           "ocrMs": timed(lambda: vision.ocr(image), 10), "embedding": {}}
    for batch in (1, 8, 32):
        images = [scene(i) for i in range(batch)]
        stats = timed(lambda: model.embed(images), 15)
        out["embedding"][f"batch{batch}"] = {**stats, "msPerImageP50": round(stats["p50"] / batch, 2)}

    jobs = list(range(128))
    started = time.perf_counter()
    serial = [_hash_one(s) for s in jobs]
    serial_s = time.perf_counter() - started
    out["multiprocessing"] = {"task": "generate and hash 128 images", "serialSeconds": round(serial_s, 2),
                              "workers": {}}
    for workers in (2, 4, 8):
        context = multiprocessing.get_context("spawn")
        with ProcessPoolExecutor(workers, mp_context=context) as pool:
            list(pool.map(_hash_one, range(workers * 8), chunksize=1))  # exclude process start-up
            started = time.perf_counter()
            parallel = list(pool.map(_hash_one, jobs, chunksize=4))
            elapsed = time.perf_counter() - started
        assert parallel == serial
        out["multiprocessing"]["workers"][str(workers)] = {
            "seconds": round(elapsed, 2), "speedup": round(serial_s / elapsed, 2)}
    out["peakRssMb"] = round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024, 1)
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("reports"))
    parser.add_argument("--count", type=int, default=120)
    args = parser.parse_args()
    report = {
        "environment": {"machine": platform.machine(), "python": platform.python_version(),
                        "cpus": os.cpu_count(), "torchThreads": vision.embedder().torch.get_num_threads()},
        "dataset": "synthetic procedural images, seeds 0..n-1",
        "duplicates": evaluate(args.count), "latency": latency(),
    }
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / "vision.json").write_text(json.dumps(report, indent=1) + "\n")
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
