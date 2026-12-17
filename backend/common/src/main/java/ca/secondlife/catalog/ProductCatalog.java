package ca.secondlife.catalog;

import ca.secondlife.Json;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import tools.jackson.databind.JsonNode;

/** Immutable in-memory view of a catalog snapshot produced by the ETL. */
public final class ProductCatalog {
    private static final Set<String> CORE = Set.of("id", "category", "brand", "model", "launchDate",
            "launchMsrpUsd", "source", "hash");

    private final Map<String, Product> byId = new LinkedHashMap<>();

    private final Map<Category, List<Product>> byCategory = new java.util.concurrent.ConcurrentHashMap<>();

    public ProductCatalog(Collection<Product> products) {
        products.forEach(p -> byId.put(p.id(), p));
    }

    @SuppressWarnings("unchecked")
    public static ProductCatalog parse(String json) {
        List<Product> out = new ArrayList<>();
        JsonNode root = Json.MAPPER.readTree(json);
        Map<String, Object> shared = root.has("source") ? Json.MAPPER.treeToValue(root.get("source"), Map.class) : null;
        for (JsonNode node : root.get("products")) {
            Map<String, Object> all = Json.MAPPER.treeToValue(node, Map.class);
            Map<String, Object> specs = new LinkedHashMap<>(all);
            specs.keySet().removeAll(CORE);
            specs.values().removeIf(v -> v == null);
            String launch = (String) all.get("launchDate");
            Number msrp = (Number) all.get("launchMsrpUsd");
            out.add(new Product((String) all.get("id"), Category.valueOf((String) all.get("category")),
                    (String) all.get("brand"), (String) all.get("model"), specs,
                    launch == null ? null : LocalDate.parse(launch),
                    msrp == null ? null : msrp.doubleValue(),
                    (Map<String, Object>) all.getOrDefault("source", shared), (String) all.get("hash")));
        }
        return new ProductCatalog(out);
    }

    /**
     * Loads the CPU/GPU snapshot plus, when present beside it, hardware parts, phones and consoles, and
     * the business computers named in public sales records.
     */
    public static ProductCatalog load(Path snapshot) {
        List<Product> all = new ArrayList<>(read(snapshot).all());
        Path data = snapshot.toAbsolutePath().getParent();
        for (Path extra : List.of(data.resolve("hardware.json"), data.resolve("devices.json"),
                data.resolveSibling("market").resolve("business-products.json"))) {
            if (Files.exists(extra)) {
                all.addAll(read(extra).all());
            }
        }
        if (Files.exists(data.resolve("hardware.json"))) {
            all.addAll(genericParts());
        }
        return new ProductCatalog(all);
    }

    private static ProductCatalog read(Path file) {
        try {
            return parse(Files.readString(file));
        } catch (IOException e) {
            throw new UncheckedIOException("cannot read catalog snapshot " + file, e);
        }
    }

    /** Used memory and SSDs are usually priced by type and size, so those classes pool comparables. */
    static List<Product> genericParts() {
        List<Product> out = new ArrayList<>();
        Map<String, Object> source = Map.of("name", "SecondLife product class (not a specific model)");
        for (String type : List.of("DDR4", "DDR5")) {
            for (int gb : new int[] {8, 16, 32, 64}) {
                out.add(new Product("ram-generic-" + type.toLowerCase() + "-" + gb + "gb", Category.RAM, "Any brand",
                        gb + " GB " + type + " desktop memory", Map.of("ramType", type, "capacityGb", gb,
                                "generic", true), null, null, source, null));
            }
        }
        for (String iface : List.of("NVME", "SATA")) {
            for (int gb : new int[] {250, 500, 1000, 2000, 4000}) {
                String size = gb >= 1000 ? gb / 1000 + " TB" : gb + " GB";
                out.add(new Product("storage-generic-" + iface.toLowerCase() + "-" + gb + "gb", Category.STORAGE,
                        "Any brand", size + " " + (iface.equals("NVME") ? "NVMe" : "SATA") + " SSD",
                        Map.of("iface", iface, "capacityGb", gb, "generic", true), null, null, source, null));
            }
        }
        return out;
    }

    public Optional<Product> find(String id) {
        return Optional.ofNullable(byId.get(id));
    }

    public Product require(String id) {
        return find(id).orElseThrow(() -> new IllegalArgumentException("unknown product: " + id));
    }

    public Collection<Product> all() {
        return byId.values();
    }

    public List<Product> byCategory(Category category) {
        return byCategory.computeIfAbsent(category,
                c -> byId.values().stream().filter(p -> p.category() == c).toList());
    }
}
