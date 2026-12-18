package ca.secondlife.app;

import ca.secondlife.Fx;
import ca.secondlife.Json;
import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.condition.Grade;
import ca.secondlife.listing.Fingerprints;
import ca.secondlife.listing.ProductMatcher;
import ca.secondlife.valuation.Observation;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import tools.jackson.databind.JsonNode;

/**
 * Parses user-provided comparables (CSV with a header row, or a JSON array).
 * Columns: productId or title, price, currency, condition, kind, date, region, source, url.
 */
public final class ComparableImport {
    public static final int MAX_ROWS = 5000;

    public record Rejected(int row, String reason) {
    }

    public record Result(List<Observation> accepted, List<Rejected> rejected) {
    }

    private final ProductCatalog catalog;
    private final Fx fx;

    public ComparableImport(ProductCatalog catalog, Fx fx) {
        this.catalog = catalog;
        this.fx = fx;
    }

    public Result parse(String content, Instant now) {
        String body = content.strip();
        List<Map<String, String>> rows = body.startsWith("[") ? json(body) : csv(body);
        if (rows.size() > MAX_ROWS) {
            throw new IllegalArgumentException("at most " + MAX_ROWS + " rows per import");
        }
        List<Observation> accepted = new ArrayList<>();
        List<Rejected> rejected = new ArrayList<>();
        for (int i = 0; i < rows.size(); i++) {
            try {
                accepted.add(row(rows.get(i), now));
            } catch (RuntimeException e) {
                rejected.add(new Rejected(i + 1, e.getMessage()));
            }
        }
        return new Result(accepted, rejected);
    }

    public Observation row(Map<String, String> row, Instant now) {
        String productId = row.get("productid");
        if (productId == null) {
            String title = require(row, "title");
            var matches = new ProductMatcher(catalog).match(title, null);
            if (matches.isEmpty() || matches.getFirst().confidence() < 0.75) {
                throw new IllegalArgumentException("could not identify the product from the title");
            }
            productId = matches.getFirst().productId();
        }
        catalog.require(productId);
        double price = Double.parseDouble(require(row, "price").replace("$", "").replace(",", "").trim());
        if (!(price > 0) || price > 1_000_000) {
            throw new IllegalArgumentException("price out of range");
        }
        String currency = row.getOrDefault("currency", "CAD").toUpperCase(Locale.ROOT);
        Instant observed = row.containsKey("date")
                ? LocalDate.parse(row.get("date")).atTime(12, 0).toInstant(ZoneOffset.UTC) : now.truncatedTo(java.time.temporal.ChronoUnit.DAYS); // same day, same entry
        if (observed.isAfter(now.plusSeconds(86_400))) {
            throw new IllegalArgumentException("date is in the future");
        }
        if (observed.isAfter(now)) {
            observed = now;
        }
        Grade grade = enumValue(Grade.class, row.get("condition"), Grade.UNKNOWN);
        Observation.Kind kind = enumValue(Observation.Kind.class, row.get("kind"), Observation.Kind.ASKING);
        String source = row.getOrDefault("source", "user import");
        String url = row.get("url");
        String identity = Fingerprints.sha256(String.join("|", productId, Double.toString(price), currency,
                observed.toString().substring(0, 10), source, url == null ? "" : url, grade.name()));
        // The same page seen again on a later day is kept as history but counted once in a valuation.
        String listing = url != null && !row.containsKey("date")
                ? Fingerprints.sha256(String.join("|", productId, Double.toString(price), currency, url)) : identity;
        return new Observation(identity, productId, fx.toCad(price, currency), price, currency, grade, kind,
                Observation.Dataset.REAL, row.get("region"), observed, source, url, listing);
    }

    private static String require(Map<String, String> row, String key) {
        String value = row.get(key);
        if (value == null) {
            throw new IllegalArgumentException("missing " + key);
        }
        return value;
    }

    private static <E extends Enum<E>> E enumValue(Class<E> type, String value, E fallback) {
        return value == null ? fallback
                : Enum.valueOf(type, value.trim().toUpperCase(Locale.ROOT).replace(' ', '_').replace('-', '_'));
    }

    private static List<Map<String, String>> json(String body) {
        List<Map<String, String>> out = new ArrayList<>();
        for (JsonNode node : Json.MAPPER.readTree(body)) {
            Map<String, String> row = new LinkedHashMap<>();
            node.properties().forEach(p -> {
                if (!p.getValue().isNull() && !p.getValue().asString().isBlank()) {
                    row.put(p.getKey().toLowerCase(Locale.ROOT), p.getValue().asString().trim());
                }
            });
            out.add(row);
        }
        return out;
    }

    private static List<Map<String, String>> csv(String body) {
        List<List<String>> records = records(body);
        List<Map<String, String>> out = new ArrayList<>();
        if (records.isEmpty()) {
            return out;
        }
        List<String> header = records.getFirst().stream().map(h -> h.trim().toLowerCase(Locale.ROOT)).toList();
        for (List<String> record : records.subList(1, records.size())) {
            Map<String, String> row = new LinkedHashMap<>();
            for (int i = 0; i < Math.min(header.size(), record.size()); i++) {
                if (!record.get(i).isBlank()) {
                    row.put(header.get(i), record.get(i).trim());
                }
            }
            if (!row.isEmpty()) {
                out.add(row);
            }
        }
        return out;
    }

    /** RFC 4180 style: quoted fields may contain commas, doubled quotes and newlines. */
    static List<List<String>> records(String body) {
        List<List<String>> out = new ArrayList<>();
        List<String> record = new ArrayList<>();
        StringBuilder field = new StringBuilder();
        boolean quoted = false;
        for (int i = 0; i < body.length(); i++) {
            char c = body.charAt(i);
            if (quoted) {
                if (c != '"') {
                    field.append(c);
                } else if (i + 1 < body.length() && body.charAt(i + 1) == '"') {
                    field.append('"');
                    i++;
                } else {
                    quoted = false;
                }
            } else if (c == '"') {
                quoted = true;
            } else if (c == ',') {
                record.add(field.toString());
                field.setLength(0);
            } else if (c == '\n' || c == '\r') {
                if (c == '\r' && i + 1 < body.length() && body.charAt(i + 1) == '\n') {
                    i++;
                }
                record.add(field.toString());
                field.setLength(0);
                out.add(record);
                record = new ArrayList<>();
            } else {
                field.append(c);
            }
        }
        if (quoted) {
            throw new IllegalArgumentException("unterminated quoted field");
        }
        record.add(field.toString());
        out.add(record);
        return out;
    }
}
