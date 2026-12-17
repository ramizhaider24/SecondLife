# syntax=docker/dockerfile:1
FROM python:3.12-slim AS base
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PIP_NO_CACHE_DIR=1 TORCH_HOME=/opt/torch \
    OMP_NUM_THREADS=4
RUN apt-get update && apt-get upgrade -y && apt-get install -y --no-install-recommends tesseract-ocr libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
# CPU-only PyTorch wheels keep the image free of GPU libraries.
RUN pip install --index-url https://download.pytorch.org/whl/cpu torch torchvision
COPY requirements*.txt requirements.in ./
RUN pip install -r requirements.txt
# The base image and torch bring old packaging tools with published fixes.
RUN pip install --upgrade "setuptools>=78.1.1" "wheel>=0.46.2" "jaraco.context>=6.1.0"
RUN python -c "from torchvision.models import mobilenet_v3_small as m, MobileNet_V3_Small_Weights as w; m(weights=w.IMAGENET1K_V1)"
COPY app app
COPY etl etl
COPY tests tests
COPY bench bench
RUN useradd --system --uid 10001 app && chmod -R a+rX /opt/torch
USER app
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
