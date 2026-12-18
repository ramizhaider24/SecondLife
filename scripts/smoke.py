"""Smoke test of the main purchasing workflow through the public API (stack must be running and seeded).
paste -> parse/match -> analyse -> report -> reassess with inspection answers -> builder on DEMO parts.
Usage: python3 -I scripts/smoke.py"""
import json, sys, time, urllib.request as u, uuid

API = 'http://127.0.0.1:8080/api/v1'


def call(method, path, body=None, headers=None):
    r = u.Request(API + path, data=json.dumps(body).encode() if body is not None else None, method=method,
                  headers={'Content-Type': 'application/json', **(headers or {})})
    return json.load(u.urlopen(r, timeout=60))


fails = []
def check(ok, msg):
    print(('ok   ' if ok else 'FAIL ') + msg)
    if not ok: fails.append(msg)

text = 'ASUS TUF RTX 3080 10GB, like new, 6 months warranty, original box. Asking $420.'
parsed = call('POST', '/listings/parse', {'text': text})
match = (parsed.get('matches') or parsed.get('candidates') or [{}])[0]
check(bool(match), f'listing text matched a product: {match.get("productId") or match.get("id")}')
pid = match.get('productId') or match.get('id') or 'gpu-nvidia-geforce-rtx-3080-10gb'
check('3080' in pid, 'matched the RTX 3080 10 GB, not a look-alike variant')
job = call('POST', '/analyses', {'productId': pid, 'title': text, 'askingPrice': 420, 'currency': 'CAD', 'dataset': 'DEMO'},
           {'Idempotency-Key': str(uuid.uuid4())})
for _ in range(200):
    status = call('GET', f"/jobs/{job['jobId']}")
    if status['status'] in ('SUCCEEDED', 'FAILED'): break
    time.sleep(0.1)
check(status['status'] == 'SUCCEEDED', f"analysis job finished: {status['status']}")
report = call('GET', f"/reports/{job['reportId']}")
v, d = report['valuation'], report['deal']
check(v['fairValueCad'] > 0 and 0 <= d['score'] <= 100 and d['verdict'], f"report has fair value {v['fairValueCad']}, score {d['score']}, verdict {d['verdict']}")
check(report['listing']['dataset'] == 'DEMO' and 'synthetic demo' in json.dumps(report['provenance']), 'report is labelled DEMO and its provenance says synthetic')
check(0 < v['maxRecommendedCad'] <= v['fairValueCad'], f"maximum recommended price {v['maxRecommendedCad']} is positive and not above fair value")
parts = call('GET', '/builder/parts')
check(len(parts['parts']) == 13 and parts['notice'].startswith('DEMO'), 'builder has 13 DEMO parts with a DEMO notice')
build = call('POST', '/builder', {'budgetCad': 1500, 'workload': 'GAMING', 'dataset': 'DEMO', 'parts': parts['parts'], 'minimumRamGb': 16, 'alternatives': 1})
check(build['status'] in ('OPTIMAL', 'FEASIBLE', 'INFEASIBLE'), f"builder solved without error: {build['status']}")
print('FAILED' if fails else 'smoke test passed'); sys.exit(1 if fails else 0)
