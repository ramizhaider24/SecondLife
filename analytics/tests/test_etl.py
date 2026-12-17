import pandas as pd

from etl import wikipedia as w


def test_gpu_names():
    assert w.gpu_model("GeForce RTX 4070 Ti SUPER") == ("NVIDIA", "GeForce RTX 4070 Ti SUPER")
    assert w.gpu_model("Radeon RX 7900 XTX (Navi 31)") == ("AMD", "Radeon RX 7900 XTX")
    assert w.gpu_model("GeForce RTX 4060 Laptop") is None


def test_cell_cleaning():
    assert w.clean("RTX 3080[12]\xa0 ") == "RTX 3080"
    assert w.usd("Jan 19, 2022 $1,599 USD") == 1599
    assert w.parse_date("Sep 17, 2020[1]") == "2020-09-17"
    assert w.parse_date("6 Mar 2025") == "2025-03-06"
    assert w.msrp_for("379 (8 GB) 429 (16 GB)", 16, True) == 429


def test_row_table_expands_memory_variants():
    table = pd.DataFrame([["GeForce RTX 4060 Ti", "May 24, 2023", "399", "8 16", "288", "22.06", "160 W"]],
                         columns=["Model", "Launch", "Launch MSRP (USD)", "Memory Size (GB)",
                                  "Memory Bandwidth (GB/s)", "Processing power FP32", "TDP"])
    records = w.parse_gpu_rows(table)
    assert [r["vramGb"] for r in records] == [8, 16]
    assert records[0]["launchMsrpUsd"] == 399 and records[0]["fp32Tflops"] == 22.06


def test_validation_drops_implausible_values_and_dedup_merges():
    issues = []
    base = {"category": "GPU", "brand": "NVIDIA", "model": "GeForce RTX 1", "vramGb": 8, "tdpWatts": 9000}
    cleaned = w.validate(dict(base), issues)
    assert cleaned["tdpWatts"] is None and issues
    report = w.Report()
    merged = w.deduplicate([dict(cleaned), dict(base, tdpWatts=150, launchDate="2020-01-01")], report)
    assert len(merged) == 1 and merged[0]["tdpWatts"] == 150 and report.duplicates_merged == 1


def test_change_detection():
    old = [{"id": "a", "hash": "1"}, {"id": "b", "hash": "2"}]
    new = [{"id": "a", "hash": "1"}, {"id": "b", "hash": "3"}, {"id": "c", "hash": "4"}]
    assert w.diff(old, new) == {"added": ["c"], "removed": [], "changed": ["b"], "unchanged": 1}
