"""Single-client latency of the read endpoints: python3 scripts/endpoint_latency.py [base_url] [n]"""
import sys, time, urllib.request as u

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8080/api/v1'
N = int(sys.argv[2]) if len(sys.argv) > 2 else 200
P = 'gpu-nvidia-geforce-rtx-3080-10gb'
PATHS = ['/products?query=3080', f'/products/{P}', f'/compare?ids={P}&dataset=DEMO', '/reports?limit=10', '/products?limit=500', '/rankings?category=GPU&dataset=DEMO']
for path in PATHS:
    url = BASE + path
    for _ in range(20):
        u.urlopen(url).read()
    t = []
    for _ in range(N):
        a = time.perf_counter(); u.urlopen(url).read(); t.append((time.perf_counter() - a) * 1000)
    t.sort()
    print(f"{path[:44]:46} p50 {t[N // 2]:6.1f}  p95 {t[int(N * .95)]:6.1f}  ms")
