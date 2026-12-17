package ca.secondlife.app;

import ca.secondlife.catalog.Product;
import ca.secondlife.condition.CategoryRules;
import ca.secondlife.condition.Condition;
import ca.secondlife.valuation.Observation;
import ca.secondlife.valuation.Valuation;
import ca.secondlife.valuation.ValuationEngine;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/** Valuation and selling advice for items the user already owns. */
public class Portfolio {
    public record Asset(String id, String productId, double purchasePriceCad, LocalDate purchaseDate,
                        Condition condition, Observation.Dataset dataset, List<Snapshot> history) {
    }

    public record Snapshot(LocalDate date, double valueCad) {
    }

    public record SellingAdvice(Long listPriceCad, Long minimumCad, String title, String description,
                                List<String> tips) {
    }

    private final MarketData market;
    private final Clock clock;
    private final ValuationEngine engine = new ValuationEngine();

    public Portfolio(MarketData market, Clock clock) {
        this.market = market;
        this.clock = clock;
    }

    public Valuation value(Product product, Condition condition, Observation.Dataset dataset) {
        var comparables = market.observations(product.id()).stream().filter(o -> o.dataset() == dataset).toList();
        return engine.value(CategoryRules.forCategory(product.category()),
                condition == null ? Condition.of(null) : condition, comparables, null, null, clock.instant());
    }

    public SellingAdvice sellingAdvice(Product product, Condition condition, Valuation valuation) {
        Condition c = condition == null ? Condition.of(null) : condition;
        String name = product.displayName();
        List<String> facts = new ArrayList<>();
        facts.add("Condition: " + c.grade().name().toLowerCase().replace('_', ' '));
        if (c.warrantyMonths() != null) {
            facts.add(c.warrantyMonths() == 0 ? "No warranty remaining" : c.warrantyMonths() + " months warranty remaining");
        }
        if (!c.accessories().isEmpty()) {
            facts.add("Includes: " + String.join(", ", c.accessories()));
        }
        var rules = CategoryRules.forCategory(product.category());
        for (var check : rules.checks()) {
            var state = c.finding(check.key()).state();
            if (state == ca.secondlife.condition.CheckState.FAULT) {
                facts.add("Known issue: " + check.label().toLowerCase() + " (fails)");
            } else if (state == ca.secondlife.condition.CheckState.OK) {
                facts.add("Checked: " + check.label().toLowerCase());
            }
        }
        String description = name + " for sale.\n\n- " + String.join("\n- ", facts)
                + "\n\nCan be demonstrated at pickup.";
        Long list = null;
        Long minimum = null;
        if (valuation.status() == Valuation.Status.OK) {
            list = Math.round(valuation.fairValueCad() * 1.07 / 5) * 5;
            minimum = Math.round(valuation.lowCad() / 5) * 5;
            description += "\nAsking $" + list + " CAD.";
        }
        return new SellingAdvice(list, minimum, name, description,
                List.of("Photograph all sides and the ports.", "Include proof that it works.",
                        "Only list conditions you have checked."));
    }
}
