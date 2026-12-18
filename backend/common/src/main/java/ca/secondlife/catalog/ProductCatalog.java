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
     * the business computers named in public sales records. {@code hardware.json} (BuildCores OpenDB, CC BY-NC-SA)
     * is deliberately not shipped with the source: without it the catalog still works, with the small invented
     * DEMO parts in {@code demo/parts-catalog.json} standing in for motherboards, memory, drives, power supplies
     * and cases. Regenerate the real file with {@code ./sl data --with-opendb}.
     */
    public static ProductCatalog load(Path snapshot) {
        List<Product> all = new ArrayList<>(read(snapshot).all());
        Path data = snapshot.toAbsolutePath().getParent();
        for (Path extra : List.of(data.resolve("hardware.json"), data.resolve("devices.json"),
                data.resolveSibling("market").resolve("business-products.json"),
                data.resolveSibling("demo").resolve("parts-catalog.json"))) {
            if (Files.exists(extra)) {
                all.addAll(read(extra).all());
            }
        }
        all.addAll(genericParts());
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

    /** All display names, lower-cased and joined by newlines, so one native scan can find a word. */
    private record NameIndex(String text, int[] starts, List<Product> products) {
    }

    private volatile NameIndex names;

    private NameIndex names() {
        NameIndex built = names;
        if (built == null) {
            List<Product> sorted = byId.values().stream()
                    .sorted(java.util.Comparator.comparing(Product::displayName)).toList();
            StringBuilder text = new StringBuilder();
            int[] starts = new int[sorted.size()];
            for (int i = 0; i < starts.length; i++) {
                starts[i] = text.length();
                text.append(sorted.get(i).displayName().toLowerCase(java.util.Locale.ROOT)).append('\n');
            }
            names = built = new NameIndex(text.toString(), starts, sorted);
        }
        return built;
    }

    /** Products whose display name contains every word, in name order. */
    public List<Product> search(String query, Category category) {
        NameIndex index = names();
        String[] words = query.toLowerCase(java.util.Locale.ROOT).trim().split("\\s+");
        // Scan for the longest word natively (String.indexOf is vectorised), then check the rest per hit.
        String lead = java.util.Arrays.stream(words).max(java.util.Comparator.comparingInt(String::length)).orElse("");
        List<Product> out = new ArrayList<>();
        if (lead.isEmpty()) {
            for (Product p : index.products()) {
                if (category == null || p.category() == category) {
                    out.add(p);
                }
            }
            return out;
        }
        int row = 0;
        for (int at = index.text().indexOf(lead); at >= 0; at = index.text().indexOf(lead, at + 1)) {
            row = java.util.Arrays.binarySearch(index.starts(), row, index.starts().length, at);
            row = row >= 0 ? row : -row - 2;
            int end = row + 1 < index.starts().length ? index.starts()[row + 1] : index.text().length();
            Product p = index.products().get(row);
            if (category == null || p.category() == category) {
                String name = index.text().substring(index.starts()[row], end);
                if (java.util.Arrays.stream(words).allMatch(name::contains)) {
                    out.add(p);
                }
            }
            at = end - 1; // the rest of this name cannot start a new row
            row++;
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
