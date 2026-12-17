package ca.secondlife.app;

import ca.secondlife.Json;
import ca.secondlife.catalog.Category;
import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.condition.Grade;
import ca.secondlife.listing.ProductMatcher;
import ca.secondlife.valuation.Observation;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import tools.jackson.databind.JsonNode;

/** Completed sales published as open government data, matched to catalog products. */
public final class PublicSales {
    public static final String SOURCE = "GCSurplus auction (Government of Canada)";
    private static final Pattern COMPUTER =
            Pattern.compile("(?i)\\b(desktop|laptop|computer|pc|tower|workstation|latitude|optiplex|thinkpad)\\b");

    private final ProductCatalog catalog;

    public PublicSales(ProductCatalog catalog) {
        this.catalog = catalog;
    }

    public List<Observation> load(Path file) {
        if (!Files.exists(file)) {
            return List.of();
        }
        JsonNode root;
        try {
            root = Json.MAPPER.readTree(Files.readString(file));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        String url = root.get("source").get("url").asString();
        ProductMatcher matcher = new ProductMatcher(catalog);
        List<Observation> out = new ArrayList<>();
        for (JsonNode lot : root.get("lots")) {
            String title = lot.get("title").asString();
            var matches = matcher.match(title, null);
            if (matches.isEmpty() || matches.getFirst().confidence() < 0.85) {
                continue;
            }
            Category category = catalog.require(matches.getFirst().productId()).category();
            boolean component = category == Category.CPU || category == Category.GPU || category == Category.RAM
                    || category == Category.STORAGE;
            if (component && COMPUTER.matcher(title).find()) {
                continue; // the price of a whole computer says nothing reliable about one part in it
            }
            double price = lot.get("price").asDouble();
            String id = lot.get("id").asString();
            String region = lot.hasNonNull("region") ? lot.get("region").asString() : null;
            out.add(new Observation(id, matches.getFirst().productId(), price, price, "CAD", Grade.UNKNOWN,
                    Observation.Kind.SOLD, Observation.Dataset.REAL, region,
                    LocalDate.parse(lot.get("date").asString()).atTime(12, 0).toInstant(ZoneOffset.UTC),
                    SOURCE, url, id));
        }
        return out;
    }
}
