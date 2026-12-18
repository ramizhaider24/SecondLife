"""Data quality and licensing checks on the committed data files. Exit code 1 on any failure.
Usage: python3 -I scripts/verify_data.py   (writes reports/data-quality.json)"""
import json, re, sys, collections, datetime, pathlib, subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
load = lambda p: json.load(open(ROOT / p))
fails: list[str] = []
facts: dict = {}


def check(ok: bool, message: str):
    if not ok:
        fails.append(message)


# hardware.json (BuildCores OpenDB, CC BY-NC-SA) is never committed; its checks run only when it was regenerated locally.
HW = ROOT / 'data/catalog/hardware.json'
wiki, dev = load('data/catalog/products.json'), load('data/catalog/devices.json')
hw = load('data/catalog/hardware.json') if HW.exists() else {'license': 'CC BY-NC-SA 4.0', 'source': {'revision': '0' * 40}, 'products': []}
demo = load('data/demo/parts-catalog.json')
biz, gcs = load('data/market/business-products.json'), load('data/market/gcsurplus.json')
sources = {s['name']: s for s in load('data/reference/sources.json')}

# 1. Identity: unique ids, required fields, a category and a brand on everything.
products = wiki['products'] + hw['products'] + dev['products'] + biz['products'] + demo['products']
ids = [p['id'] for p in products]
dupes = [i for i, n in collections.Counter(ids).items() if n > 1]
check(not dupes, f'duplicate product ids: {dupes[:5]}')
missing = [p['id'] for p in products if not (p.get('category') and p.get('brand') and p.get('model'))]
check(not missing, f'{len(missing)} products lack category, brand or model: {missing[:3]}')
facts['products'] = len(products)
facts['byCategory'] = dict(collections.Counter(p['category'] for p in products).most_common())

# 2. Licensing: each file declares a licence, and it matches the registry and the upstream statement.
check(wiki['license'] == 'CC BY-SA 4.0', 'wikipedia licence changed')
check(hw['license'] == 'CC BY-NC-SA 4.0', 'OpenDB licence changed')
check(len(hw['source']['revision']) == 40, 'OpenDB revision is not a full commit hash')
check(biz['license'] == 'Open Government Licence - Canada', 'GCSurplus licence changed')
registry_text = json.dumps(sources)
for needle in ['CC BY-NC-SA 4.0', 'CC BY-SA 4.0', 'Open Government Licence']:
    check(needle in registry_text, f'sources.json does not mention {needle}')
no_source = [p['id'] for p in wiki['products'] + dev['products'] if not p.get('source', {}).get('revision')]
check(not no_source, f'{len(no_source)} Wikipedia records without a revision: {no_source[:3]}')
check(all(p.get('ref') for p in hw['products']), 'OpenDB records without a file reference')
check(all(p['brand'] == 'DEMO' and p.get('demo') is True for p in demo['products']), 'a demo part is not labelled DEMO')
check(all(p['name'].startswith('DEMO ') for p in load('data/demo/parts.json')['parts']), 'a demo builder part is not labelled DEMO')
facts['openDbPresentLocally'] = HW.exists()

# 2b. Publication: restricted data must not be tracked by git, and no tracked file may carry OpenDB records.
tracked = subprocess.run(['git', '-C', str(ROOT), 'ls-files'], capture_output=True, text=True, check=True).stdout.split('\n')
check(not [t for t in tracked if re.search(r'hardware(-quality)?\.json$', t)], 'a restricted OpenDB file is tracked by git')
carriers = subprocess.run(['git', '-C', str(ROOT), 'grep', '-l', '-E', '"ref": ?"open-db/', 'HEAD'], capture_output=True, text=True).stdout.split()
check(not carriers, f'tracked files contain OpenDB records: {carriers[:3]}')

# 3. Specifications are plausible, not just present.
bad: list[str] = []
for p in wiki['products']:
    if p['category'] == 'GPU' and not (0.5 <= (p.get('fp32Tflops') or 1) <= 400): bad.append(p['id'])
    if p['category'] == 'GPU' and not (1 <= (p.get('vramGb') or 1) <= 96): bad.append(p['id'])
    if p['category'] == 'CPU' and not (1 <= (p.get('cores') or 1) <= 256): bad.append(p['id'])
    if p.get('tdpWatts') is not None and not (1 <= p['tdpWatts'] <= 1500): bad.append(p['id'])
    if p.get('launchMsrpUsd') is not None and not (20 <= p['launchMsrpUsd'] <= 20000): bad.append(p['id'])
    if p.get('launchDate') and not re.fullmatch(r'\d{4}-\d{2}-\d{2}', p['launchDate']): bad.append(p['id'])
check(not bad, f'implausible specification values: {sorted(set(bad))[:5]}')

# 4. Market data: real dates, plausible prices, no personal data kept.
lots = gcs['lots']
today = datetime.date.today().isoformat()
check(all(re.fullmatch(r'\d{4}-\d{2}-\d{2}', l['date']) and '2000' < l['date'] <= today for l in lots), 'GCSurplus date out of range')
check(all(0 < l['price'] < 1_000_000 for l in lots), 'GCSurplus price out of range')
check(set().union(*[set(l) for l in lots]) <= {'title', 'price', 'date', 'region', 'id'}, 'GCSurplus lots carry fields other than title, price, date, region, id')
pii = re.compile(r'[\w.+-]+@[\w-]+\.[\w.]+|\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b')
leaks = [l['id'] for l in lots if pii.search(l['title'])]
check(not leaks, f'email or phone number in {len(leaks)} lot titles: {leaks[:3]}')
facts['gcsurplusLots'] = len(lots)
facts['gcsurplusDates'] = [min(l['date'] for l in lots), max(l['date'] for l in lots)]

# 5. Completeness of what the valuation relies on.
gpu = [p for p in wiki['products'] if p['category'] == 'GPU']
cpu = [p for p in wiki['products'] if p['category'] == 'CPU']
share = lambda rows, key: round(sum(1 for r in rows if r.get(key) is not None) / len(rows), 3)
facts['completeness'] = {'gpuFp32': share(gpu, 'fp32Tflops'), 'gpuVram': share(gpu, 'vramGb'), 'gpuMsrp': share(gpu, 'launchMsrpUsd'),
                         'cpuCores': share(cpu, 'cores'), 'cpuMsrp': share(cpu, 'launchMsrpUsd'), 'cpuLaunchDate': share(cpu, 'launchDate')}
check(facts['completeness']['gpuFp32'] > 0.95 and facts['completeness']['cpuCores'] > 0.95, 'core specification completeness fell below 95%')
facts['identityOnly'] = sum(1 for p in products if p.get('identityOnly')) + len(dev['products'])
facts['failures'] = fails
pathlib.Path(ROOT / 'reports').mkdir(exist_ok=True)
json.dump(facts, open(ROOT / 'reports/data-quality.json', 'w'), indent=1)
print(json.dumps({k: v for k, v in facts.items() if k != 'byCategory'}, indent=1))
sys.exit(1 if fails else 0)
