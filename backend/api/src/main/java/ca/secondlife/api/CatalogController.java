package ca.secondlife.api;

import ca.secondlife.Json;
import ca.secondlife.app.ComparableImport;
import ca.secondlife.app.MarketData;
import ca.secondlife.catalog.Category;
import ca.secondlife.catalog.Product;
import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.condition.CategoryRules;
import ca.secondlife.listing.ListingParser;
import ca.secondlife.listing.ParsedListing;
import ca.secondlife.listing.ProductMatcher;
import ca.secondlife.store.Repository;
import ca.secondlife.valuation.Observation;
import jakarta.validation.Valid;
import java.time.Clock;
import java.time.format.DateTimeParseException;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
class CatalogController {
    private final ProductCatalog catalog;
    private final Repository repository;
    private final MarketData market;
    private final ComparableImport importer;
    private final Clock clock;

    CatalogController(ProductCatalog catalog, Repository repository, MarketData market,
                      ComparableImport importer, Clock clock) {
        this.catalog = catalog;
        this.repository = repository;
        this.market = market;
        this.importer = importer;
        this.clock = clock;
    }

    record Summary(String id, Category category, String name, String brand, Double launchMsrpUsd) {
        static Summary of(Product p) {
            return new Summary(p.id(), p.category(), p.displayName(), p.brand(), p.launchMsrpUsd());
        }
    }

    record ProductPage(List<Summary> items, int total) {
    }

    @GetMapping("/products")
    ProductPage products(@RequestParam(defaultValue = "") String query,
                         @RequestParam(required = false) Category category,
                         @RequestParam(defaultValue = "50") int limit,
                         @RequestParam(defaultValue = "0") int offset) {
        String[] words = query.toLowerCase().trim().split("\\s+");
        List<Summary> all = catalog.all().stream()
                .filter(p -> category == null || p.category() == category)
                .filter(p -> Arrays.stream(words).allMatch(p.displayName().toLowerCase()::contains))
                .sorted(Comparator.comparing(Product::displayName)).map(Summary::of).toList();
        int from = Math.clamp(offset, 0, all.size());
        return new ProductPage(all.subList(from, Math.min(all.size(), from + Math.clamp(limit, 1, 500))), all.size());
    }

    @GetMapping("/products/{id}")
    Product product(@PathVariable String id) {
        return catalog.find(id).orElseThrow(() -> new Errors.NotFound("product"));
    }

    @GetMapping("/categories")
    List<Map<String, Object>> categories() {
        return Arrays.stream(Category.values()).map(c -> {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("category", c);
            out.put("catalogProducts", catalog.byCategory(c).size());
            out.put("specData", c.catalogBacked() ? "open-data" : "manual-entry-only");
            out.put("checks", CategoryRules.forCategory(c).checks());
            return out;
        }).toList();
    }

    record ParseResult(ParsedListing extracted, List<ProductMatcher.Match> matches) {
    }

    @PostMapping("/listings/parse")
    ParseResult parse(@Valid @RequestBody Requests.Parse request) {
        String text = (request.title() == null ? "" : request.title()) + "\n"
                + (request.text() == null ? "" : request.text());
        ProductMatcher matcher = new ProductMatcher(catalog);
        // The title is the most reliable place for the model; fall back to the whole text.
        List<ProductMatcher.Match> matches = request.title() == null ? List.of() : matcher.match(request.title(), null);
        return new ParseResult(new ListingParser().parse(text),
                matches.isEmpty() ? matcher.match(text, null) : matches);
    }

    record PreviewRequest(@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max = 50_000)
                          String text) {
    }

    record Preview(String title, double price, String currency, String condition, String kind,
                   List<ProductMatcher.Match> matches) {
    }

    /** Reads pasted or screenshot text into rows for the person to check. Saves nothing. */
    @PostMapping("/comparables/preview")
    List<Preview> preview(@Valid @RequestBody PreviewRequest request) {
        ProductMatcher matcher = new ProductMatcher(catalog);
        return ca.secondlife.app.ComparableText.parse(request.text()).stream()
                .map(e -> new Preview(e.title(), e.price(), e.currency(), e.grade().name(), e.kind(),
                        matcher.match(e.title(), null))).toList();
    }

    record ObservationPage(List<Observation> items, String nextCursor) {
    }

    @GetMapping("/products/{id}/observations")
    ObservationPage observations(@PathVariable String id, @RequestParam(defaultValue = "50") int limit,
                                 @RequestParam(required = false) String cursor) {
        product(id);
        var page = repository.observationPage(id, Math.clamp(limit, 1, 200), cursor);
        return new ObservationPage(page.items().stream().map(i -> Json.read(i.data(), Observation.class)).toList(),
                page.nextCursor());
    }

    record Added(boolean added, Observation observation) {
    }

    @PostMapping("/products/{id}/observations")
    Added add(@PathVariable String id, @Valid @RequestBody Requests.AddObservation r) {
        product(id);
        Map<String, String> row = new LinkedHashMap<>();
        row.put("productid", id);
        row.put("price", r.price().toString());
        put(row, "currency", r.currency());
        put(row, "condition", r.condition());
        put(row, "kind", r.kind());
        put(row, "date", r.date());
        put(row, "region", r.region());
        put(row, "source", r.source());
        put(row, "url", r.url());
        Observation observation;
        try {
            observation = importer.row(row, clock.instant());
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("date must be YYYY-MM-DD");
        }
        return new Added(market.add(observation), observation);
    }

    private static void put(Map<String, String> row, String key, String value) {
        if (value != null && !value.isBlank()) {
            row.put(key, value);
        }
    }
}
