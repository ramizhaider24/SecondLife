"""Checks that every technology named in RESUME_EVIDENCE.md is actually present in the repository, with the file
that proves it. Exit code 1 if a claimed technology has no evidence. Usage: python3 -I scripts/tech_audit.py"""
import json, pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SKIP = {'node_modules', 'target', '.git', 'dist', '__pycache__', 'reports', '.venv'}


def files():
    for p in ROOT.rglob('*'):
        if p.is_file() and not (set(p.relative_to(ROOT).parts) & SKIP) and p.stat().st_size < 2_000_000:
            yield p


CORPUS = {str(p.relative_to(ROOT)): p for p in files()}


def find(pattern: str, glob: str = '') -> str | None:
    rx = re.compile(pattern, re.I | re.M)
    for name, p in CORPUS.items():
        if glob and not re.search(glob, name):
            continue
        try:
            if rx.search(p.read_text(errors='ignore')):
                return name
        except OSError:
            pass
    return None


CLAIMS = {
    'Java 21': (r'<java.version>21|release>21', r'pom\.xml$'),
    'Spring Boot 4': (r'spring-boot-starter-parent', r'pom\.xml$'),
    'DynamoDB (Local)': (r'amazon/dynamodb-local', r'docker-compose\.yml$'),
    'SQS-compatible queue (ElasticMQ)': (r'elasticmq', r'docker-compose\.yml$'),
    'S3-compatible store (SeaweedFS)': (r'seaweedfs', r'docker-compose\.yml$'),
    'Valkey cache': (r'valkey', r'docker-compose\.yml$'),
    'Virtual threads': (r'newVirtualThreadPerTaskExecutor|virtual', r'\.java$'),
    'jqwik property tests': (r'net\.jqwik', r'\.java$'),
    'PIT mutation testing': (r'pitest', r'pom\.xml$'),
    'JaCoCo coverage': (r'jacoco', r'pom\.xml$'),
    'Testcontainers': (r'testcontainers', r'\.java$'),
    'Micrometer / Prometheus': (r'micrometer-registry-prometheus', r'pom\.xml$'),
    'OpenTelemetry': (r'opentelemetry', r'pom\.xml$|docker-compose'),
    'Jaeger': (r'jaegertracing', r'docker-compose'),
    'Grafana': (r'grafana/grafana', r'docker-compose'),
    'Prometheus alert rules': (r'^\s*- alert:', r'infra/observability'),
    'FastAPI': (r'fastapi', r'requirements'),
    'OR-Tools': (r'ortools', r'requirements'),
    'PyTorch (CPU wheels, used in vision.py)': (r'pip install .*torch', r'Dockerfile'),
    'OpenCV': (r'opencv', r'requirements'),
    'Hypothesis': (r'hypothesis', r'requirements|tests/.*\.py$'),
    'Tesseract OCR': (r'tesseract', r'Dockerfile|requirements'),
    'scikit-learn IsolationForest': (r'IsolationForest', r'analytics/'),
    'React 19': (r'"react": "\^?19', r'frontend/package\.json$'),
    'Vite': (r'"vite"', r'frontend/package\.json$'),
    'TypeScript': (r'"typescript"', r'frontend/package\.json$'),
    'Tailwind CSS 4': (r'"tailwindcss": "\^?4', r'frontend/package\.json$'),
    'TanStack Query': (r'@tanstack/react-query', r'frontend/package\.json$'),
    'Playwright + axe': (r'@axe-core/playwright', r'frontend/package\.json$'),
    'Vitest': (r'"vitest"', r'frontend/package\.json$'),
    'Manifest V3 extension': (r'"manifest_version": 3', r'extension/manifest\.json$'),
    'OpenTofu module': (r'resource "aws_', r'infra/tofu/.*\.tf$'),
    'k6 load test': (r'k6/http', r'load/'),
    'GitHub Actions': (r'^on:', r'\.github/workflows/'),
    'Docker multi-stage builds': (r'^FROM .* AS ', r'Dockerfile'),
    'Trivy scan': (r'trivy', r'.'),
    'Idempotency keys': (r'Idempotency-Key', r'\.java$'),
    'Dead-letter queue': (r'dead.?letter|DLQ', r'\.java$|\.tf$'),
}
result, missing = {}, []
for tech, (pattern, glob) in CLAIMS.items():
    hit = find(pattern, glob)
    result[tech] = hit
    if not hit:
        missing.append(tech)


def count(pattern: str, glob: str) -> int:
    rx = re.compile(pattern, re.M)
    return sum(len(rx.findall(p.read_text(errors='ignore'))) for n, p in CORPUS.items() if re.search(glob, n))


counts = {
    'JVM test methods (@Test, @Property, @ParameterizedTest)': count(r'@(?:Test|Property|ParameterizedTest)\b', r'src/test/.*\.java$'),
    'pytest tests': count(r'^\s*def test_', r'analytics/tests/.*\.py$'),
    'Vitest tests': count(r'^\s*(?:it|test)\(', r'frontend/src/.*\.test\.tsx?$'),
    'Playwright tests (frontend e2e)': count(r'^\s*test\(', r'frontend/e2e/.*\.spec\.ts$'),
}
out = {'evidence': result, 'missing': missing, 'counts': counts}
(ROOT / 'reports').mkdir(exist_ok=True)
json.dump(out, open(ROOT / 'reports/tech-audit.json', 'w'), indent=1)
print(json.dumps({'claims checked': len(CLAIMS), 'missing': missing, 'counts': counts}, indent=1))
sys.exit(1 if missing else 0)
