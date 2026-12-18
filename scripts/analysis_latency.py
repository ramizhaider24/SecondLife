"""Single-client end-to-end analysis latency (submit to finished, 50 ms polling): python3 scripts/analysis_latency.py [n]"""
import json, sys, time, uuid, urllib.request as u

API = 'http://127.0.0.1:8080/api/v1'
def call(method, path, body=None, headers=None):
    r = u.Request(API + path, data=json.dumps(body).encode() if body is not None else None, method=method, headers={'Content-Type': 'application/json', **(headers or {})})
    return json.load(u.urlopen(r))
n = int(sys.argv[1]) if len(sys.argv) > 1 else 30
call('POST', '/demo/seed')
times = []
for i in range(n + 3):
    t = time.perf_counter()
    job = call('POST', '/analyses', {'productId': 'gpu-nvidia-geforce-rtx-3080-10gb', 'title': f'lat {i}', 'askingPrice': 400, 'currency': 'CAD', 'dataset': 'DEMO'}, {'Idempotency-Key': str(uuid.uuid4())})['jobId']
    while call('GET', f'/jobs/{job}')['status'] not in ('SUCCEEDED', 'FAILED'):
        time.sleep(0.05)
    if i >= 3:
        times.append((time.perf_counter() - t) * 1000)
times.sort()
print(f'{n} sequential analyses: p50 {times[n // 2]:.0f} ms  p95 {times[int(n * .95)]:.0f} ms  min {times[0]:.0f}  max {times[-1]:.0f}')
