#!/usr/bin/env python3
"""Failure injection against the running Compose stack. Destroys local demo data.

Usage: scripts/chaos.py [scenario ...]   Results go to reports/failure/results.json.
"""
import json, os, subprocess, sys, time, urllib.error, urllib.request, uuid
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
API = "http://127.0.0.1:8080/api/v1"
PRODUCT = "gpu-nvidia-geforce-rtx-3080-10gb"


def compose(*args, env=None):
    subprocess.run(["docker", "compose", *args], cwd=ROOT, check=True, capture_output=True,
                   env={**os.environ, "RATE_LIMIT_PER_MINUTE": "1000000", **(env or {})})


def call(method, path, body=None, headers=None, raw=None, timeout=30):
    data = raw if raw is not None else json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(API + path, data=data, method=method,
                                     headers={"Content-Type": "application/json", **(headers or {})})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, json.loads(response.read() or b"null")
    except urllib.error.HTTPError as error:
        text = error.read().decode(errors="replace")  # the servlet container's own errors are HTML
        try:
            return error.code, json.loads(text or "null")
        except ValueError:
            return error.code, text
    except (OSError, ValueError) as error:
        return 0, str(error)


def submit(key=None):
    body = {"productId": PRODUCT, "title": "chaos", "askingPrice": 400, "currency": "CAD", "dataset": "DEMO"}
    return call("POST", "/analyses", body, {"Idempotency-Key": key} if key else None)


def wait_for(predicate, timeout=300, every=0.5):
    started = time.monotonic()
    while time.monotonic() - started < timeout:
        if predicate():
            return round(time.monotonic() - started, 1)
        time.sleep(every)
    return None


def status(job):
    code, body = call("GET", f"/jobs/{job}")
    return body["status"] if code == 200 else None


def done(job):
    return status(job) in ("SUCCEEDED", "FAILED")


def ready():
    wait_for(lambda: call("GET", "/ops/summary")[0] == 200, 120)


def reset():
    compose("up", "-d")
    ready()
    call("DELETE", "/data?confirm=DELETE")
    call("POST", "/demo/seed")


def worker_started():
    """True once the (re)created worker container has finished starting; its log restarts with the container."""
    logs = subprocess.run(["docker", "logs", "secondlife-worker-1"], capture_output=True, text=True, cwd=ROOT)
    return "Started WorkerApplication" in logs.stdout + logs.stderr


def worker_killed_mid_job():
    compose("up", "-d", "worker", env={"CHAOS_DELAY_MS": "8000", "WORKER_LEASE_SECONDS": "15"})
    # Wait for the recreated worker to finish starting rather than guessing how long that takes on a busy machine.
    assert wait_for(worker_started, 240) is not None, "worker never came up"
    job = submit()[1]["jobId"]
    assert wait_for(lambda: status(job) == "RUNNING", 30) is not None, "job never started"
    compose("kill", "worker")
    compose("up", "-d", "worker", env={"WORKER_LEASE_SECONDS": "15"})
    seconds = wait_for(lambda: done(job))
    return {"passed": status(job) == "SUCCEEDED", "secondsToRecover": seconds,
            "attempts": call("GET", f"/jobs/{job}")[1]["attempts"],
            "note": "includes worker restart; redelivery waits for the 60 s visibility timeout"}


def duplicate_requests():
    key = str(uuid.uuid4())
    results = [submit(key)[1] for _ in range(20)]
    jobs, reports = {r["jobId"] for r in results}, {r["reportId"] for r in results}
    wait_for(lambda: done(next(iter(jobs))))
    listed = call("GET", "/reports?limit=50")[1]["items"]
    return {"passed": len(jobs) == 1 and len(reports) == 1 and len(listed) == 1,
            "requests": 20, "jobs": len(jobs), "reports": len(listed)}


def database_unavailable():
    compose("stop", "dynamodb")
    try:
        code, body = submit()
    finally:
        compose("start", "dynamodb")
    seconds = wait_for(lambda: submit()[0] == 202, 120)
    return {"passed": code == 503 and seconds is not None, "statusWhileDown": code,
            "bodyWhileDown": body, "secondsUntilWritesAccepted": seconds}


def queue_backlog():
    compose("stop", "worker")
    jobs = [submit()[1]["jobId"] for _ in range(200)]
    compose("start", "worker")
    seconds = wait_for(lambda: all(done(j) for j in jobs[-20:]) and all(done(j) for j in jobs), 600, 2)
    succeeded = sum(status(j) == "SUCCEEDED" for j in jobs)
    return {"passed": succeeded == 200, "jobs": 200, "succeeded": succeeded,
            "secondsToDrainIncludingWorkerStart": seconds}


def queue_restart_loses_messages():
    compose("stop", "worker")
    jobs = [submit()[1]["jobId"] for _ in range(5)]
    compose("restart", "elasticmq")
    time.sleep(3)
    accepted_after, _ = submit()
    compose("start", "worker")
    seconds = wait_for(lambda: all(done(j) for j in jobs), 330, 2)
    new_job = submit()[1]["jobId"]
    new_seconds = wait_for(lambda: done(new_job), 30)
    return {"passed": seconds is not None and new_seconds is not None,
            "lostMessageJobsRecoveredAfterSeconds": seconds, "newJobCompletesWithin30s": new_seconds is not None,
            "statuses": [status(j) for j in jobs]}


def poison_job_is_dead_lettered():
    compose("up", "-d", "worker", env={"CHAOS_FAILURE_RATE": "1.0"})
    time.sleep(10)
    job = submit()[1]["jobId"]
    seconds = wait_for(lambda: done(job), 300, 2)
    result = call("GET", f"/jobs/{job}")[1]
    compose("up", "-d", "worker")
    return {"passed": result["status"] == "FAILED" and result["attempts"] == 5,
            "status": result["status"], "attempts": result["attempts"], "error": result["error"],
            "secondsToGiveUp": seconds}


def analytics_unavailable():
    compose("stop", "analytics")
    history = call("GET", f"/products/{PRODUCT}/history?dataset=DEMO")
    job = submit()[1]["jobId"]
    wait_for(lambda: done(job), 30)
    outcome = status(job)
    compose("start", "analytics")
    return {"passed": history[0] == 200 and history[1]["forecastUnavailable"] is not None and outcome == "SUCCEEDED",
            "historyStatus": history[0], "forecastMessage": history[1].get("forecastUnavailable"),
            "analysisStillSucceeds": outcome}


def cache_unavailable():
    compose("stop", "valkey")
    job = submit()[1]
    wait_for(lambda: done(job["jobId"]), 30)
    outcome = status(job["jobId"])
    compose("start", "valkey")
    return {"passed": outcome == "SUCCEEDED", "analysisWithoutCache": outcome}


def malformed_input():
    checks = {
        "invalid JSON": call("POST", "/analyses", raw=b"{nope")[0],
        "negative price": call("POST", "/analyses", {"productId": PRODUCT, "askingPrice": -1})[0],
        "unknown product": call("POST", "/analyses", {"productId": "gpu-nope", "askingPrice": 1})[0],
        "oversized description": call("POST", "/analyses", {"productId": PRODUCT, "description": "x" * 2_000_000})[0],
        "cross-origin write": call("POST", "/demo/seed", headers={"Origin": "https://evil.example"})[0],
        "foreign Host header": call("GET", "/products", headers={"Host": "evil.example"})[0],
        "path traversal id": call("GET", "/reports/..%2F..%2Fetc%2Fpasswd")[0],
    }
    return {"passed": all(400 <= code < 500 for code in checks.values()), "statusCodes": checks}


def interrupted_import():
    rows = "title,price,condition,kind\n" + "".join(f"RTX 3070 8GB,{200 + i},good,sold\n" for i in range(200))
    compose("up", "-d", "worker", env={"CHAOS_DELAY_MS": "8000", "WORKER_LEASE_SECONDS": "15"})
    time.sleep(10)
    sent = call("POST", "/imports/comparables", {"content": rows})[1]
    assert wait_for(lambda: status(sent["jobId"]) == "RUNNING", 30) is not None
    compose("kill", "worker")
    compose("up", "-d", "worker", env={"WORKER_LEASE_SECONDS": "15"})
    seconds = wait_for(lambda: done(sent["jobId"]))
    summary = call("GET", f"/imports/comparables/{sent['id']}")[1]
    return {"passed": status(sent["jobId"]) == "SUCCEEDED" and summary["accepted"] == 200,
            "secondsToRecover": seconds, "accepted": summary.get("accepted"), "added": summary.get("added")}


SCENARIOS = [worker_killed_mid_job, duplicate_requests, database_unavailable, queue_backlog,
             queue_restart_loses_messages, poison_job_is_dead_lettered, analytics_unavailable,
             cache_unavailable, malformed_input, interrupted_import]

if __name__ == "__main__":
    wanted = set(sys.argv[1:])
    out = ROOT / "reports" / "failure" / "results.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    results = json.loads(out.read_text()) if out.exists() else {}
    failed = False
    for scenario in SCENARIOS:
        name = scenario.__name__
        if wanted and name not in wanted:
            continue
        reset()
        try:
            result = scenario()
        except Exception as error:  # a broken scenario is a failed scenario, reported as such
            result = {"passed": False, "error": repr(error)}
        result["ranAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        results[name] = result
        failed |= not result["passed"]
        out.write_text(json.dumps(results, indent=2) + "\n")
        print(("PASS " if result["passed"] else "FAIL ") + name, json.dumps(result)[:400], flush=True)
    compose("up", "-d")
    sys.exit(1 if failed else 0)
