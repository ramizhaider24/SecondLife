package ca.secondlife.api;

import ca.secondlife.Fx;
import ca.secondlife.Json;
import ca.secondlife.advice.OwnershipCost;
import ca.secondlife.app.AnalyticsClient;
import ca.secondlife.app.MarketData;
import ca.secondlife.app.MarketPrices;
import ca.secondlife.catalog.PerformanceIndex;
import ca.secondlife.catalog.Product;
import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.compat.CompatibilityEngine;
import ca.secondlife.compat.Part;
import ca.secondlife.compat.Sockets;
import ca.secondlife.valuation.Observation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

/** Comparison, compatibility, upgrades, PC building, cost of ownership and price history. */
@RestController
@RequestMapping("/api/v1")
class AdvisorController {
    private final ProductCatalog catalog;
    private final MarketPrices prices;
    private final MarketData market;
    private final AnalyticsClient analytics;
    private final Fx fx;
    private final Path dataDir;
    private final CompatibilityEngine compatibility = new CompatibilityEngine();

    AdvisorController(ProductCatalog catalog, MarketPrices prices, MarketData market, AnalyticsClient analytics,
                      Fx fx, @Value("${secondlife.data-dir}") String dataDir) {
        this.catalog = catalog;
        this.prices = prices;
        this.market = market;
        this.analytics = analytics;
        this.fx = fx;
        this.dataDir = Path.of(dataDir);
    }

    record Compared(Product product, Map<PerformanceIndex.Workload, Double> indexes, Double marketPriceCad,
                    Double launchPriceCad, Double indexPerDollar) {
    }

    record Comparison(String method, String notice, PerformanceIndex.Workload workload, List<Compared> items) {
    }

    @GetMapping("/compare")
    Comparison compare(@RequestParam List<String> ids,
                       @RequestParam(defaultValue = "GAMING") PerformanceIndex.Workload workload,
                       @RequestParam(defaultValue = "REAL") Observation.Dataset dataset) {
        if (ids.size() > 6) {
            throw new IllegalArgumentException("compare at most 6 products");
        }
        List<Product> products = ids.stream().map(catalog::require).toList();
        if (products.stream().map(Product::category).distinct().count() > 1) {
            throw new IllegalArgumentException("indexes are not comparable across categories");
        }
        List<Compared> items = products.stream().map(p -> {
            Map<PerformanceIndex.Workload, Double> indexes = new LinkedHashMap<>();
            for (var w : PerformanceIndex.Workload.values()) {
                PerformanceIndex.of(p, w).ifPresent(v -> indexes.put(w, v));
            }
            var median = prices.median(p.id(), dataset);
            Double price = median.isPresent() ? median.getAsDouble() : null;
            Double launch = p.launchMsrpUsd() == null ? null : fx.toCad(p.launchMsrpUsd(), "USD");
            Double perDollar = price == null || !indexes.containsKey(workload) ? null
                    : Math.round(indexes.get(workload) / price * 1000) / 1000.0;
            return new Compared(p, indexes, price, launch, perDollar);
        }).toList();
        return new Comparison(PerformanceIndex.METHOD,
                "Theoretical indexes from published specifications, not benchmark results.", workload, items);
    }

    record PartsRequest(@NotEmpty @Size(max = 10) List<Part> parts) {
    }

    @PostMapping("/compatibility")
    CompatibilityEngine.Result check(@Valid @RequestBody PartsRequest request) {
        return compatibility.check(request.parts().stream().map(this::fill).toList());
    }

    /** Completes a catalog part with its published specifications; anything the caller sent wins. */
    private Part fill(Part part) {
        Product p = part.id() == null ? null : catalog.find(part.id()).orElse(null);
        if (p == null) {
            return part;
        }
        Map<String, Object> merged = new LinkedHashMap<>();
        Json.MAPPER.convertValue(part, Map.class).forEach((k, v) -> {
            if (v != null) {
                merged.put((String) k, v);
            }
        });
        merged.putIfAbsent("name", p.displayName());
        merged.put("category", p.category().name());
        for (String key : List.of("socket", "chipset", "ramType", "maxRamGb", "capacityGb", "formFactor", "m2Slots",
                "sataPorts", "iface", "watts", "tdpWatts", "maxGpuLengthMm", "formFactors", "vramGb", "sockets",
                "heightMm", "maxCoolerHeightMm")) {
            Object value = p.specs().get(key);
            if (value != null) {
                merged.putIfAbsent(key, value instanceof Double d ? (Object) d.intValue() : value);
            }
        }
        if (p.category() == ca.secondlife.catalog.Category.CPU) {
            if (Sockets.of(p) != null) {
                merged.putIfAbsent("socket", Sockets.of(p));
            }
            if (Sockets.series(p) != null) {
                merged.putIfAbsent("series", Sockets.series(p));
            }
        }
        return Json.MAPPER.convertValue(merged, Part.class);
    }

    record UpgradeRequest(@NotNull String currentProductId, PerformanceIndex.Workload workload,
                          @Positive double budgetCad, Observation.Dataset dataset, List<Part> system) {
    }

    record Upgrade(String productId, String name, double index, double upliftPercent, double priceCad,
                   String priceBasis, CompatibilityEngine.Result compatibility) {
    }

    record UpgradeResult(double currentIndex, List<Upgrade> options, List<String> notes) {
    }

    @PostMapping("/advisor/upgrade")
    UpgradeResult upgrade(@Valid @RequestBody UpgradeRequest request) {
        Product current = catalog.require(request.currentProductId());
        var workload = request.workload() == null ? PerformanceIndex.Workload.GAMING : request.workload();
        var dataset = request.dataset() == null ? Observation.Dataset.REAL : request.dataset();
        double mine = PerformanceIndex.of(current, workload)
                .orElseThrow(() -> new IllegalArgumentException("no performance data for that product"));
        List<Part> system = request.system() == null ? List.of() : request.system().stream().map(this::fill).toList();
        List<Upgrade> options = new ArrayList<>();
        var known = prices.medians(catalog.byCategory(current.category()).stream()
                .filter(c -> PerformanceIndex.of(c, workload).isPresent()).map(Product::id).toList(), dataset);
        for (Product candidate : catalog.byCategory(current.category())) {
            var index = PerformanceIndex.of(candidate, workload);
            if (index.isEmpty() || index.getAsDouble() < mine * 1.15) {
                continue;
            }
            Double price = known.get(candidate.id());
            if (price == null || price > request.budgetCad()) {
                continue;
            }
            List<Part> parts = new ArrayList<>(system.stream()
                    .filter(p -> !p.category().name().equals(candidate.category().name())).toList());
            parts.add(fill(Part.of(candidate.id(), Part.Type.valueOf(candidate.category().name()),
                    candidate.displayName()).build()));
            var fit = compatibility.check(parts);
            if (fit.state() != CompatibilityEngine.State.INCOMPATIBLE) {
                options.add(new Upgrade(candidate.id(), candidate.displayName(), index.getAsDouble(),
                        Math.round((index.getAsDouble() / mine - 1) * 100), price,
                        "median of recent " + dataset + " comparables", fit));
            }
        }
        options.sort(Comparator.comparingDouble((Upgrade u) -> u.upliftPercent() / u.priceCad()).reversed());
        List<String> notes = new ArrayList<>(List.of("Uplift is from a theoretical specification index."));
        if (options.isEmpty()) {
            notes.add("No upgrade with known " + dataset + " prices is at least 15% faster within this budget.");
        }
        if (system.isEmpty()) {
            notes.add("Add your motherboard, power supply and case to verify compatibility.");
        }
        return new UpgradeResult(mine, options.stream().limit(10).toList(), notes);
    }

    record Ranked(String productId, String name, double index, double priceCad, double indexPerHundredDollars) {
    }

    record Ranking(String notice, List<Ranked> items) {
    }

    @GetMapping("/rankings")
    Ranking rankings(@RequestParam ca.secondlife.catalog.Category category,
                     @RequestParam(defaultValue = "GAMING") PerformanceIndex.Workload workload,
                     @RequestParam(defaultValue = "REAL") Observation.Dataset dataset) {
        List<Ranked> ranked = new ArrayList<>();
        List<Product> rated = catalog.byCategory(category).stream()
                .filter(p -> PerformanceIndex.of(p, workload).isPresent()).toList();
        var known = prices.medians(rated.stream().map(Product::id).toList(), dataset);
        for (Product p : rated) {
            Double price = known.get(p.id());
            if (price != null) {
                double index = PerformanceIndex.of(p, workload).orElseThrow();
                ranked.add(new Ranked(p.id(), p.displayName(), index, price, Math.round(index / price * 1000) / 10.0));
            }
        }
        ranked.sort(Comparator.comparingDouble(Ranked::indexPerHundredDollars).reversed());
        return new Ranking("Theoretical index per dollar of recent " + dataset + " comparables; not a benchmark.",
                ranked.stream().limit(25).toList());
    }

    @GetMapping("/builder/parts")
    JsonNode demoParts() throws IOException {
        return Json.MAPPER.readTree(Files.readString(dataDir.resolve("demo/parts.json")));
    }

    record BuildRequest(@Positive double budgetCad, PerformanceIndex.Workload workload, Observation.Dataset dataset,
                        @Size(max = 200) List<Part> parts, List<Part> owned, Double minimumGpuIndex,
                        Integer minimumRamGb, Integer maxPsuWatts, Integer maxGpuLengthMm, Integer alternatives) {
    }

    record Build(List<Part> parts, double totalCad, double score, CompatibilityEngine.Result compatibility) {
    }

    record BuildResult(List<Build> builds, String status, long solveMillis, List<String> notes) {
    }

    @PostMapping("/builder")
    BuildResult build(@Valid @RequestBody BuildRequest r) {
        var workload = r.workload() == null ? PerformanceIndex.Workload.GAMING : r.workload();
        var dataset = r.dataset() == null ? Observation.Dataset.REAL : r.dataset();
        List<Part> candidates = new ArrayList<>();
        List<Product> rated = catalog.all().stream()
                .filter(p -> PerformanceIndex.of(p, workload).isPresent()).toList();
        var known = prices.medians(rated.stream().map(Product::id).toList(), dataset);
        for (Product p : rated) {
            Double price = known.get(p.id());
            if (price != null) {
                candidates.add(fill(Part.of(p.id(), Part.Type.valueOf(p.category().name()), p.displayName())
                        .with("priceCad", price).with("performance", PerformanceIndex.of(p, workload).orElseThrow())
                        .build()));
            }
        }
        if (r.parts() != null) {
            candidates.addAll(r.parts().stream().map(this::fill).filter(p -> p.priceCad() != null).toList());
        }
        List<Part> owned = r.owned() == null ? List.of() : r.owned().stream().map(this::fill).toList();
        Map<String, Object> problem = new LinkedHashMap<>();
        problem.put("budget", r.budgetCad());
        problem.put("candidates", candidates);
        problem.put("owned", owned);
        problem.put("minimumGpuIndex", r.minimumGpuIndex());
        problem.put("minimumRamGb", r.minimumRamGb());
        problem.put("maxPsuWatts", r.maxPsuWatts());
        problem.put("maxGpuLengthMm", r.maxGpuLengthMm());
        problem.put("alternatives", r.alternatives() == null ? 3 : Math.clamp(r.alternatives(), 1, 5));
        problem.put("cpuWeight", workload == PerformanceIndex.Workload.PRODUCTIVITY ? 0.6 : 0.35);
        JsonNode solved = analytics.post("/optimize/build", problem);
        Map<String, Part> byId = new LinkedHashMap<>();
        candidates.forEach(p -> byId.put(p.id(), p));
        owned.forEach(p -> byId.put(p.id(), p));
        List<Build> builds = new ArrayList<>();
        for (JsonNode node : solved.get("builds")) {
            List<Part> parts = new ArrayList<>();
            node.get("partIds").forEach(id -> parts.add(byId.get(id.asString())));
            // The solver's answer is verified again by the rule engine.
            var fit = compatibility.check(parts);
            if (fit.state() != CompatibilityEngine.State.INCOMPATIBLE) {
                builds.add(new Build(parts, node.get("totalCad").asDouble(), node.get("score").asDouble(), fit));
            }
        }
        List<String> notes = new ArrayList<>(List.of("Performance uses theoretical specification indexes.",
                "Parts you own cost nothing toward the budget."));
        if (candidates.stream().noneMatch(p -> p.category() == Part.Type.GPU)) {
            notes.add("No " + dataset + " GPU prices are known yet. Import comparables or use demo data.");
        }
        return new BuildResult(builds, solved.get("status").asString(), solved.get("solveMillis").asLong(), notes);
    }

    record TcoRequest(@NotNull OwnershipCost.Usage usage, @NotEmpty @Size(max = 4) List<OwnershipCost.Option> options) {
    }

    @PostMapping("/tco")
    List<OwnershipCost.Result> ownership(@Valid @RequestBody TcoRequest request) {
        return request.options().stream().map(o -> OwnershipCost.of(o, request.usage())).toList();
    }

    record Point(String date, double priceCad, String kind, String grade) {
    }

    record History(List<Point> points, JsonNode forecast, String forecastUnavailable) {
    }

    @GetMapping("/products/{id}/history")
    History history(@PathVariable String id, @RequestParam(defaultValue = "REAL") Observation.Dataset dataset,
                    @RequestParam(defaultValue = "6") int months) {
        catalog.require(id);
        List<Point> points = market.observations(id).stream().filter(o -> o.dataset() == dataset)
                .sorted(Comparator.comparing(Observation::observedAt))
                .map(o -> new Point(o.observedAt().toString().substring(0, 10),
                        Math.round(o.priceCad() / o.grade().factor() * 100) / 100.0, o.kind().name(), o.grade().name()))
                .toList();
        if (points.isEmpty()) {
            return new History(points, null, "No price history yet.");
        }
        try {
            return new History(points, analytics.post("/forecast", Map.of("months", Math.clamp(months, 1, 24),
                    "points", points)), null);
        } catch (AnalyticsClient.Unavailable e) {
            return new History(points, null, "The forecasting service is unavailable.");
        }
    }
}
