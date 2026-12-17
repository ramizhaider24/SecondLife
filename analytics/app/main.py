from __future__ import annotations

import json
import logging
import os
import time
from typing import Literal

from fastapi import FastAPI, HTTPException, Request, Response
from prometheus_client import CONTENT_TYPE_LATEST, Histogram, generate_latest
from pydantic import BaseModel, ConfigDict, Field
from starlette.concurrency import run_in_threadpool

from app import forecast as forecasting
from app import optimizer, vision

MAX_UPLOAD = 8 * 1024 * 1024


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        return json.dumps({"@timestamp": self.formatTime(record), "level": record.levelname,
                           "logger": record.name, "message": record.getMessage()})


handler = logging.StreamHandler()
handler.setFormatter(JsonFormatter())
logging.basicConfig(level=logging.INFO, handlers=[handler], force=True)

app = FastAPI(title="SecondLife analysis service", version="1.0.0")
LATENCY = Histogram("secondlife_analytics_seconds", "Request latency", ["path", "status"])

if os.environ.get("OTEL_EXPORTER_OTLP_ENDPOINT"):
    from opentelemetry import trace
    from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
    from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export import BatchSpanProcessor

    provider = TracerProvider()
    provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter()))
    trace.set_tracer_provider(provider)
    FastAPIInstrumentor.instrument_app(app, excluded_urls="health,metrics")


@app.middleware("http")
async def measure(request: Request, call_next):
    started = time.perf_counter()
    response = await call_next(request)
    route = request.scope.get("route")
    LATENCY.labels(getattr(route, "path", "unmatched"), str(response.status_code)).observe(
        time.perf_counter() - started)
    return response


@app.get("/health")
def health() -> dict:
    return {"status": "UP"}


@app.get("/metrics")
def metrics() -> Response:
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)


class Part(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str
    category: Literal["CPU", "GPU", "MOTHERBOARD", "RAM", "STORAGE", "PSU", "CASE"]
    priceCad: float | None = Field(default=None, ge=0)


class BuildProblem(BaseModel):
    budget: float = Field(gt=0, le=1_000_000)
    candidates: list[Part] = Field(max_length=1000)
    owned: list[Part] = Field(default_factory=list, max_length=10)
    minimumGpuIndex: float | None = None
    minimumRamGb: int | None = None
    maxPsuWatts: int | None = None
    maxGpuLengthMm: int | None = None
    alternatives: int = Field(default=3, ge=1, le=5)
    cpuWeight: float = Field(default=0.35, ge=0, le=1)


@app.post("/optimize/build")
def build(problem: BuildProblem) -> dict:
    data = problem.model_dump()
    data["candidates"] = [c for c in data["candidates"] if c["priceCad"] is not None]
    return optimizer.solve(data)


class PricePoint(BaseModel):
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    priceCad: float = Field(gt=0)


class History(BaseModel):
    months: int = Field(default=6, ge=1, le=24)
    points: list[PricePoint] = Field(min_length=1, max_length=5000)


@app.post("/forecast")
def predict(history: History) -> dict:
    return forecasting.forecast([p.model_dump() for p in history.points], history.months)


@app.post("/images/analyze")
async def analyze_image(request: Request) -> dict:
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > MAX_UPLOAD:
            raise HTTPException(413, "image too large")
    try:
        return await run_in_threadpool(vision.analyze, bytes(data))
    except vision.InvalidImage as exc:
        raise HTTPException(422, str(exc)) from exc
