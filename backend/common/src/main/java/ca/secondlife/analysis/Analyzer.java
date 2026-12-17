package ca.secondlife.analysis;

import ca.secondlife.Fx;
import ca.secondlife.advice.Negotiation;
import ca.secondlife.catalog.PerformanceIndex;
import ca.secondlife.catalog.Product;
import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.condition.CategoryRules;
import ca.secondlife.condition.CheckState;
import ca.secondlife.condition.Condition;
import ca.secondlife.condition.Finding;
import ca.secondlife.condition.Grade;
import ca.secondlife.condition.Provenance;
import ca.secondlife.deal.DealScore;
import ca.secondlife.deal.DealScorer;
import ca.secondlife.deal.RiskAnalyzer;
import ca.secondlife.deal.RiskFlag;
import ca.secondlife.listing.ListingParser;
import ca.secondlife.listing.ParsedListing;
import ca.secondlife.listing.ProductMatcher;
import ca.secondlife.valuation.Comparables;
import ca.secondlife.valuation.Observation;
import ca.secondlife.valuation.Stats;
import ca.secondlife.valuation.Valuation;
import ca.secondlife.valuation.ValuationEngine;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Orchestrates valuation, risk, score and advice for one listing. Pure apart from the lookup passed in. */
public final class Analyzer {
    private final ProductCatalog catalog;
    private final Fx fx;
    private final Clock clock;
    private final ValuationEngine engine = new ValuationEngine();
    private final ListingParser parser = new ListingParser();

    public Analyzer(ProductCatalog catalog, Fx fx, Clock clock) {
        this.catalog = catalog;
        this.fx = fx;
        this.clock = clock;
    }

    /** Fills gaps in the user's condition with seller-reported facts from the text; the user wins. */
    public static Condition merge(Condition user, ParsedListing parsed) {
        Condition base = user == null ? Condition.of(Grade.UNKNOWN) : user;
        Map<String, Finding> findings = new LinkedHashMap<>(parsed.findings());
        base.findings().forEach((key, finding) -> {
            if (finding.state() != CheckState.UNKNOWN) {
                findings.put(key, finding);
            }
        });
        boolean inferGrade = base.grade() == Grade.UNKNOWN && parsed.grade() != Grade.UNKNOWN;
        return new Condition(inferGrade ? parsed.grade() : base.grade(),
                inferGrade ? Provenance.SELLER_REPORTED : base.gradeProvenance(), findings,
                base.warrantyMonths() != null ? base.warrantyMonths() : parsed.warrantyMonths(),
                base.accessories().isEmpty() ? parsed.accessories() : base.accessories(),
                base.batteryHealthPct() != null ? base.batteryHealthPct() : parsed.batteryHealthPct());
    }

    public Report analyze(String reportId, Listing listing, Comparables comparables,
                          int duplicateDescriptions, int reusedImages, int version) {
        Product product = catalog.require(listing.productId());
        CategoryRules rules = CategoryRules.forCategory(product.category());
        String text = (listing.title() == null ? "" : listing.title()) + "\n"
                + (listing.description() == null ? "" : listing.description());
        ParsedListing parsed = parser.parse(text);
        Condition condition = merge(listing.condition(), parsed);
        Double price = listing.askingPrice() != null ? listing.askingPrice() : parsed.price();
        String currency = listing.askingPrice() != null && listing.currency() != null
                ? listing.currency() : parsed.currency();
        Double askingCad = price == null ? null : fx.toCad(price, currency);
        LocalDate today = LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC);

        List<Observation> market = comparables.of(product.id()).stream()
                .filter(o -> o.dataset() == listing.dataset()).toList();
        Valuation valuation = engine.value(rules, condition, market, listing.region(), askingCad, clock.instant());

        // With no text there is nothing to judge the match by: the user picked the product.
        double confidence = text.isBlank() ? 1.0 : new ProductMatcher(catalog).match(text, product.category())
                .stream().filter(m -> m.productId().equals(product.id())).mapToDouble(ProductMatcher.Match::confidence)
                .findFirst().orElse(0.4);
        List<RiskFlag> risks = new RiskAnalyzer().analyze(product, listing.title(), listing.description(),
                condition, parsed, valuation, askingCad, duplicateDescriptions, reusedImages, confidence, today);
        DealScore deal = new DealScorer().score(product, rules, condition, valuation, askingCad, risks,
                new DealScorer.Use(listing.workload(), listing.minVramGb(), listing.budgetCad()), catalog, fx, today);

        Map<String, Object> provenance = new LinkedHashMap<>();
        provenance.put("specifications", product.source());
        provenance.put("comparables", market.stream().map(Observation::source).distinct().sorted().toList());
        provenance.put("comparableDataset", listing.dataset().name());
        provenance.put("fx", Map.of("source", fx.source(), "date", fx.date().toString()));
        provenance.put("valuationMethod", ValuationEngine.METHOD);
        provenance.put("performanceMethod", PerformanceIndex.METHOD);
        provenance.put("askingPrice", listing.askingPrice() != null ? "entered by user" : "extracted from text");

        return new Report(reportId, listing, product, confidence, condition, askingCad, valuation, deal, risks,
                Negotiation.of(product, rules, condition, valuation, askingCad), rules.checks(),
                alternatives(product, listing, askingCad, comparables), provenance, version, clock.instant());
    }

    /** Products with a market median (or launch price) near the asking price and higher performance per dollar. */
    private List<Report.Alternative> alternatives(Product product, Listing listing, Double askingCad,
                                                  Comparables comparables) {
        var workload = listing.workload() == null ? PerformanceIndex.Workload.GAMING : listing.workload();
        var own = PerformanceIndex.of(product, workload);
        Double budget = listing.budgetCad() != null ? listing.budgetCad() : askingCad;
        if (own.isEmpty() || budget == null) {
            return List.of();
        }
        List<Report.Alternative> out = new ArrayList<>();
        List<Product> candidates = new ArrayList<>();
        for (Product other : catalog.byCategory(product.category())) {
            var index = PerformanceIndex.of(other, workload);
            if (other.id().equals(product.id()) || index.isEmpty() || index.getAsDouble() < own.getAsDouble() * 0.95) {
                continue;
            }
            if (listing.minVramGb() != null && other.spec("vramGb") != null && other.spec("vramGb") < listing.minVramGb()) {
                continue;
            }
            candidates.add(other);
        }
        var observations = comparables.ofAll(candidates.stream().map(Product::id).toList());
        for (Product other : candidates) {
            var index = PerformanceIndex.of(other, workload);
            double[] prices = observations.get(other.id()).stream().filter(o -> o.dataset() == listing.dataset())
                    .mapToDouble(Observation::priceCad).toArray();
            Double price = prices.length >= ValuationEngine.MIN_COMPARABLES ? Stats.median(prices) : null;
            String basis = "median of " + prices.length + " " + listing.dataset() + " comparables";
            if (price != null && price <= budget * 1.1) {
                out.add(new Report.Alternative(other.id(), other.displayName(), index.getAsDouble(),
                        Stats.round2(index.getAsDouble() / own.getAsDouble()), Stats.round2(price), basis));
            }
        }
        out.sort(Comparator.comparingDouble((Report.Alternative a) -> a.performanceIndex() / a.priceCad()).reversed());
        return out.stream().limit(5).toList();
    }
}
