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

    public ProductCatalog(Collection<Product> products) {
        products.forEach(p -> byId.put(p.id(), p));
    }

    @SuppressWarnings("unchecked")
    public static ProductCatalog parse(String json) {
        List<Product> out = new ArrayList<>();
        for (JsonNode node : Json.MAPPER.readTree(json).get("products")) {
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
                    (Map<String, Object>) all.get("source"), (String) all.get("hash")));
        }
        return new ProductCatalog(out);
    }

    public static ProductCatalog load(Path snapshot) {
        try {
            return parse(Files.readString(snapshot));
        } catch (IOException e) {
            throw new UncheckedIOException("cannot read catalog snapshot " + snapshot, e);
        }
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
        return byId.values().stream().filter(p -> p.category() == category).toList();
    }
}
