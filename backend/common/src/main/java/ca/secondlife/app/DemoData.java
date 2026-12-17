package ca.secondlife.app;

import ca.secondlife.Fx;
import ca.secondlife.catalog.Product;
import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.condition.Grade;
import ca.secondlife.valuation.Observation;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/**
 * Deterministic SYNTHETIC price observations for demonstrations and tests. These are generated from
 * a launch price and an assumed decay curve. They are not market data.
 */
public final class DemoData {
    public static final String SOURCE = "SecondLife synthetic demo data (not real prices)";
    public static final List<String> PRODUCTS = List.of(
            "gpu-nvidia-geforce-rtx-3060-12gb", "gpu-nvidia-geforce-rtx-3060-ti-8gb",
            "gpu-nvidia-geforce-rtx-3070-8gb", "gpu-nvidia-geforce-rtx-3080-10gb",
            "gpu-nvidia-geforce-rtx-4060-8gb", "gpu-nvidia-geforce-rtx-4070-12gb",
            "gpu-nvidia-geforce-rtx-4070-super-12gb", "gpu-amd-radeon-rx-6700-xt-12gb",
            "gpu-amd-radeon-rx-6800-xt-16gb", "gpu-amd-radeon-rx-7800-xt-16gb",
            "gpu-intel-arc-b580-12gb", "cpu-amd-ryzen-5-5600x", "cpu-amd-ryzen-7-5800x3d",
            "cpu-amd-ryzen-7-7800x3d", "cpu-intel-core-i5-12400f", "cpu-intel-core-i7-13700k");

    private DemoData() {
    }

    public static List<Observation> generate(ProductCatalog catalog, Fx fx, LocalDate today, int perProduct) {
        List<Observation> out = new ArrayList<>();
        for (String id : PRODUCTS) {
            Product p = catalog.find(id).orElse(null);
            if (p == null || p.launchMsrpUsd() == null) {
                continue;
            }
            Random random = new Random(id.hashCode());
            LocalDate launch = p.launchDate() == null ? today.minusYears(3) : p.launchDate();
            for (int i = 0; i < perProduct; i++) {
                int daysAgo = i * 300 / perProduct + random.nextInt(5);
                LocalDate date = today.minusDays(daysAgo);
                double months = Math.max(0, ChronoUnit.DAYS.between(launch, date) / 30.44);
                double retained = Math.max(0.28, 0.9 * Math.pow(0.987, months));
                Grade grade = switch (random.nextInt(10)) {
                    case 0, 1 -> Grade.LIKE_NEW;
                    case 2, 3 -> Grade.FAIR;
                    default -> Grade.GOOD;
                };
                double price = Math.round(p.launchMsrpUsd() * fx.cadPer().get("USD") * retained * grade.factor()
                        * (1 + random.nextGaussian() * 0.07));
                String key = "demo-" + id + "-" + i;
                Instant at = date.atStartOfDay().toInstant(ZoneOffset.UTC);
                out.add(new Observation(key, id, price, price, "CAD", grade,
                        random.nextInt(3) == 0 ? Observation.Kind.ASKING : Observation.Kind.SOLD,
                        Observation.Dataset.DEMO, random.nextBoolean() ? "ON" : "BC", at, SOURCE, null, key));
            }
        }
        return out;
    }
}
