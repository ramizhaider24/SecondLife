import io

import cv2
import numpy as np
import pytest
from PIL import Image, ImageDraw, ImageFont

from app import vision


def png(image):
    buffer = io.BytesIO()
    image.save(buffer, "PNG")
    return buffer.getvalue()


def pattern(seed, size=(800, 600)):
    rng = np.random.default_rng(seed)
    image = Image.new("RGB", size, tuple(int(v) for v in rng.integers(40, 200, 3)))
    draw = ImageDraw.Draw(image)
    for _ in range(40):
        x, y = rng.integers(0, size[0] - 50), rng.integers(0, size[1] - 50)
        w, h = rng.integers(20, 250, 2)
        draw.rectangle([x, y, x + w, y + h], fill=tuple(int(v) for v in rng.integers(0, 255, 3)))
    return image


def distance(a, b):
    return bin(int(a, 16) ^ int(b, 16)).count("1")


def test_hash_survives_recompression_and_separates_different_images():
    original = pattern(1)
    buffer = io.BytesIO()
    original.resize((400, 300)).save(buffer, "JPEG", quality=40)
    copy = Image.open(io.BytesIO(buffer.getvalue())).convert("RGB")
    assert distance(vision.phash(original), vision.phash(copy)) <= 6
    assert distance(vision.phash(original), vision.phash(pattern(2))) > 16


def test_detects_blur():
    sharp = pattern(3)
    blurred = Image.fromarray(cv2.GaussianBlur(np.asarray(sharp), (0, 0), 8))
    assert vision.quality(sharp)["sharpness"] > vision.quality(blurred)["sharpness"] * 5
    assert any("blurry" in i for i in vision.quality(blurred)["issues"])


def test_ocr_reads_a_model_number():
    image = Image.new("RGB", (1200, 300), "white")
    ImageDraw.Draw(image).text((60, 90), "GeForce RTX 3080 10GB", fill="black",
                               font=ImageFont.load_default(size=80))
    assert "3080" in vision.ocr(image)


def test_embeddings_are_unit_length_and_closer_for_copies():
    original = pattern(4)
    cropped = original.crop((40, 30, 760, 570))
    vectors = vision.embedder().embed([original, cropped, pattern(5)])
    assert np.allclose(np.linalg.norm(vectors, axis=1), 1, atol=1e-5)
    assert vectors[0] @ vectors[1] > vectors[0] @ vectors[2]


@pytest.mark.parametrize("payload", [b"", b"not an image", b"\x89PNG\r\n\x1a\n" + b"\0" * 40,
                                     b"<svg onload='alert(1)'/>"])
def test_rejects_invalid_uploads(payload):
    with pytest.raises(vision.InvalidImage):
        vision.analyze(payload)


def test_rejects_unsupported_formats():
    buffer = io.BytesIO()
    pattern(6).save(buffer, "BMP")
    with pytest.raises(vision.InvalidImage):
        vision.decode(buffer.getvalue())
