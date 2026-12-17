package ca.secondlife;

import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.condition.Grade;
import ca.secondlife.valuation.Observation;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Map;

public final class TestData {
    public static final Instant NOW = Instant.parse("2026-06-01T12:00:00Z");
    public static final Clock CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);
    public static final Fx FX = new Fx(LocalDate.of(2026, 6, 1), "test", Map.of("CAD", 1.0, "USD", 1.4));
    public static final ProductCatalog CATALOG =
            ProductCatalog.load(Path.of("..", "..", "data", "catalog", "products.json"));
    public static final String RTX_3080 = "gpu-nvidia-geforce-rtx-3080-10gb";

    private TestData() {
    }

    public static Observation obs(String id, double price, long daysAgo) {
        return obs(id, price, daysAgo, Grade.GOOD, Observation.Kind.SOLD);
    }

    public static Observation obs(String id, double price, long daysAgo, Grade grade, Observation.Kind kind) {
        return new Observation(id, RTX_3080, price, price, "CAD", grade, kind, Observation.Dataset.REAL, "ON",
                NOW.minus(Duration.ofDays(daysAgo)), "test", null, id);
    }
}
