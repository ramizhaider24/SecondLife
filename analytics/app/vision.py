"""CPU image analysis: quality, perceptual hash, CNN embedding and OCR.

Nothing here judges internal condition; a photo cannot show whether electronics work.
"""
from __future__ import annotations

import io
import threading

import cv2
import numpy as np
import pytesseract
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_PIXELS = 40_000_000
BLUR_THRESHOLD = 100.0
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


class InvalidImage(ValueError):
    pass


def decode(data: bytes) -> Image.Image:
    """Decode an untrusted upload, rejecting anything that is not a reasonably sized raster image."""
    try:
        probe = Image.open(io.BytesIO(data))
        if probe.format not in {"JPEG", "PNG", "WEBP"}:
            raise InvalidImage("unsupported format")
        if probe.width * probe.height > MAX_PIXELS:
            raise InvalidImage("image dimensions are too large")
        probe.load()
        return ImageOps.exif_transpose(probe).convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, SyntaxError) as exc:
        raise InvalidImage("not a readable image") from exc


def quality(image: Image.Image) -> dict:
    gray = np.asarray(image.convert("L"))
    # A fixed analysis width makes the blur measure comparable across resolutions.
    if gray.shape[1] > 1024:
        height = round(gray.shape[0] * 1024 / gray.shape[1])
        gray = cv2.resize(gray, (1024, height), interpolation=cv2.INTER_AREA)
    sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(gray.mean())
    issues = []
    if sharpness < BLUR_THRESHOLD:
        issues.append("Image looks blurry; ask for a sharper photo.")
    if brightness < 50:
        issues.append("Image is very dark.")
    elif brightness > 215:
        issues.append("Image is very bright or washed out.")
    if min(image.size) < 480:
        issues.append("Resolution is low; small damage will not be visible.")
    return {"width": image.width, "height": image.height, "sharpness": round(sharpness, 1),
            "brightness": round(brightness, 1), "issues": issues}


def phash(image: Image.Image) -> str:
    """64-bit DCT perceptual hash."""
    small = np.asarray(image.convert("L").resize((32, 32), Image.Resampling.LANCZOS), dtype=np.float32)
    low = cv2.dct(small)[:8, :8].flatten()
    bits = low > np.median(low[1:])
    return f"{int(''.join('1' if b else '0' for b in bits), 2):016x}"


class Embedder:
    """MobileNetV3-Small (ImageNet weights) as a feature extractor, CPU only."""

    def __init__(self) -> None:
        import torch
        from torchvision.models import MobileNet_V3_Small_Weights, mobilenet_v3_small

        self.torch = torch
        weights = MobileNet_V3_Small_Weights.IMAGENET1K_V1
        model = mobilenet_v3_small(weights=weights)
        model.classifier = torch.nn.Identity()
        self.model = model.eval()
        self.transform = weights.transforms()

    def embed(self, images: list[Image.Image]) -> np.ndarray:
        batch = self.torch.stack([self.transform(i) for i in images])
        with self.torch.inference_mode():
            features = self.model(batch)
        return self.torch.nn.functional.normalize(features, dim=1).numpy()


_embedder: Embedder | None = None
_lock = threading.Lock()


def embedder() -> Embedder:
    global _embedder
    with _lock:
        if _embedder is None:
            _embedder = Embedder()
        return _embedder


def ocr(image: Image.Image) -> str:
    gray = image.convert("L")
    if gray.width < 1200:
        factor = 1200 / gray.width
        gray = gray.resize((1200, round(gray.height * factor)), Image.Resampling.LANCZOS)
    elif gray.width > 2400:
        gray = gray.resize((2400, round(gray.height * 2400 / gray.width)), Image.Resampling.LANCZOS)
    try:
        text = pytesseract.image_to_string(gray, timeout=20)
    except RuntimeError:
        return ""
    return "\n".join(line.strip() for line in text.splitlines() if line.strip())[:5000]


def analyze(data: bytes) -> dict:
    image = decode(data)
    return {"quality": quality(image), "phash": phash(image),
            "embedding": [round(float(v), 5) for v in embedder().embed([image])[0]],
            "ocrText": ocr(image),
            "notice": "Visual checks only. A photo cannot show internal damage, battery health or reliability."}
