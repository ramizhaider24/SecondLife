# ADR 4: Duplicate photos need a hash match OR an embedding match
**Status:** accepted. **Context:** `analytics/bench/vision_bench.py` on 120 synthetic originals.
**Decision:** duplicate if pHash distance <= 10 or MobileNetV3 cosine >= 0.93.
**Consequences:** recall 0.91 at 0 observed false positives on that synthetic set (pHash alone 0.68). Crops of
12% are still mostly missed (0.40). Real listing photos have not been evaluated.
