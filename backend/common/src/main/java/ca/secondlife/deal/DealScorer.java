package ca.secondlife.deal;

import static ca.secondlife.valuation.Stats.clamp;

import ca.secondlife.Fx;
import ca.secondlife.catalog.PerformanceIndex;
import ca.secondlife.catalog.Product;
import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.condition.CategoryRules;
import ca.secondlife.condition.Check;
import ca.secondlife.condition.CheckState;
import ca.secondlife.condition.Condition;
import ca.secondlife.condition.Grade;
import ca.secondlife.valuation.Valuation;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * Transparent weighted score, version 1. Components without evidence are left out and the
 * remaining weights are rescaled. Confidence is reported separately by the valuation.
 */
public final class DealScorer {
    public static final String VERSION = "deal-score-v1";

    public record Use(PerformanceIndex.Workload workload, Double minVramGb, Double budgetCad) {
    }

    public DealScore score(Product product, CategoryRules rules, Condition condition, Valuation valuation,
                           Double askingCad, List<RiskFlag> risks, Use use, ProductCatalog catalog, Fx fx,
                           LocalDate today) {
        List<DealScore.Component> parts = new ArrayList<>();
        boolean priced = valuation.status() == Valuation.Status.OK && askingCad != null;

        if (priced) {
            double ratio = askingCad / valuation.fairValueCad();
            parts.add(part("price", "Price vs fair value", 30, 65 + (1 - ratio) * 180,
                    "Asking is " + Math.round(ratio * 100) + "% of estimated fair value."));
        } else {
            parts.add(missing("price", "Price vs fair value", 30, "Needs an asking price and enough comparables."));
        }

        long faults = rules.checks().stream().filter(c -> condition.finding(c.key()).state() == CheckState.FAULT).count();
        long unknown = rules.checks().stream().filter(c -> condition.finding(c.key()).state() == CheckState.UNKNOWN).count();
        if (condition.grade() == Grade.UNKNOWN && faults == 0 && unknown == rules.checks().size()) {
            parts.add(missing("condition", "Condition", 20, "Nothing is known about condition."));
        } else {
            double base = switch (condition.grade()) {
                case NEW_SEALED -> 100;
                case LIKE_NEW -> 92;
                case GOOD -> 80;
                case FAIR -> 58;
                case POOR -> 35;
                case FOR_PARTS -> 8;
                case UNKNOWN -> 55;
            };
            parts.add(part("condition", "Condition", 20, base - 15 * faults - 3 * unknown,
                    faults + " fault(s), " + unknown + " unverified check(s)."));
        }

        parts.add(performance(product, askingCad, use, catalog, fx));

        if (product.launchDate() != null) {
            double years = ChronoUnit.DAYS.between(product.launchDate(), today) / 365.25;
            parts.add(part("life", "Remaining useful life", 10, 100 * (1 - years / rules.expectedLifeYears()),
                    "About " + Math.round(years * 10) / 10.0 + " years since launch; assumed useful life "
                            + Math.round(rules.expectedLifeYears()) + " years."));
        } else {
            parts.add(missing("life", "Remaining useful life", 10, "Launch date unknown."));
        }

        Integer warranty = condition.warrantyMonths();
        parts.add(warranty == null ? missing("warranty", "Warranty", 5, "Warranty status unknown.")
                : part("warranty", "Warranty", 5, warranty == 0 ? 30 : 60 + warranty * 1.5,
                warranty + " months remaining (as reported)."));

        if (priced) {
            double repairs = 0;
            for (Check c : rules.checks()) {
                var finding = condition.finding(c.key());
                if (finding.state() == CheckState.FAULT) {
                    Double cost = finding.repairCostCad() != null ? finding.repairCostCad() : c.repairCostCad();
                    repairs += cost == null ? 0 : cost;
                }
            }
            parts.add(part("repairs", "Repair exposure", 5,
                    100 - 200 * repairs / Math.max(1, valuation.fairValueCad()),
                    repairs == 0 ? "No known repair costs." : "About $" + Math.round(repairs) + " of repairs."));
        } else {
            parts.add(missing("repairs", "Repair exposure", 5, "Needs a valuation."));
        }

        double penalty = risks.stream().mapToDouble(r -> switch (r.severity()) {
            case HIGH -> 45;
            case MEDIUM -> 20;
            case LOW -> 7;
        }).sum();
        parts.add(part("risk", "Listing risk indicators", 10, 100 - penalty, risks.size() + " indicator(s)."));
        parts.add(suitability(product, askingCad, use));

        List<String> caps = new ArrayList<>();
        if (!priced) {
            return new DealScore(null, "Not enough evidence to score this deal", true, VERSION, parts, caps);
        }
        int weight = parts.stream().filter(p -> p.points() != null).mapToInt(DealScore.Component::weight).sum();
        double total = parts.stream().filter(p -> p.points() != null)
                .mapToDouble(p -> (double) p.points() * p.weight()).sum() / weight;
        boolean severeRisk = risks.stream().anyMatch(r -> r.severity() == RiskFlag.Severity.HIGH);
        boolean criticalFault = rules.checks().stream()
                .anyMatch(c -> c.critical() && condition.finding(c.key()).state() == CheckState.FAULT);
        if (severeRisk) {
            total = Math.min(total, 45);
            caps.add("Capped at 45 because of a high-severity risk indicator.");
        }
        if (criticalFault) {
            total = Math.min(total, 30);
            caps.add("Capped at 30 because a critical function is faulty.");
        }
        int score = (int) Math.round(total);
        boolean provisional = valuation.confidenceLevel() == Valuation.Level.LOW;
        String verdict = score >= 75 ? "Good buy" : score >= 60 ? "Fair deal" : score >= 45 ? "Negotiate first" : "Avoid";
        if (provisional) {
            verdict += " (provisional: limited evidence)";
        }
        return new DealScore(score, verdict, provisional, VERSION, List.copyOf(parts), List.copyOf(caps));
    }

    /** Compares performance per dollar with the median of the category at launch list prices. */
    private DealScore.Component performance(Product product, Double askingCad, Use use,
                                            ProductCatalog catalog, Fx fx) {
        var workload = use == null || use.workload() == null ? PerformanceIndex.Workload.GAMING : use.workload();
        var mine = PerformanceIndex.of(product, workload);
        if (mine.isEmpty() || askingCad == null || askingCad <= 0) {
            return missing("performance", "Performance per dollar", 15, "No performance data or price.");
        }
        double[] reference = catalog.byCategory(product.category()).stream()
                .filter(p -> p.launchMsrpUsd() != null && p.launchDate() != null && p.launchDate().getYear() >= 2022)
                .map(p -> {
                    var idx = PerformanceIndex.of(p, workload);
                    return idx.isEmpty() ? null : idx.getAsDouble() / fx.toCad(p.launchMsrpUsd(), "USD");
                })
                .filter(Objects::nonNull).mapToDouble(Double::doubleValue).toArray();
        if (reference.length == 0) {
            return missing("performance", "Performance per dollar", 15, "No reference products.");
        }
        double ratio = mine.getAsDouble() / askingCad / ca.secondlife.valuation.Stats.median(reference);
        return part("performance", "Performance per dollar", 15, clamp(50 * ratio, 0, 100),
                Math.round(ratio * 100) + "% of the median launch-price value for recent products "
                        + "(theoretical spec index, not a benchmark).");
    }

    private DealScore.Component suitability(Product product, Double askingCad, Use use) {
        if (use == null || (use.minVramGb() == null && use.budgetCad() == null)) {
            return missing("suitability", "Fits your needs", 5, "No requirements entered.");
        }
        double points = 100;
        List<String> why = new ArrayList<>();
        Double vram = product.spec("vramGb");
        if (use.minVramGb() != null && vram != null && vram < use.minVramGb()) {
            points -= 60;
            why.add("below your minimum memory");
        }
        if (use.budgetCad() != null && askingCad != null && askingCad > use.budgetCad()) {
            points -= 50;
            why.add("over your budget");
        }
        return part("suitability", "Fits your needs", 5, points,
                why.isEmpty() ? "Meets your stated requirements." : String.join(", ", why));
    }

    private static DealScore.Component part(String key, String label, int weight, double points, String why) {
        return new DealScore.Component(key, label, weight, (int) Math.round(clamp(points, 0, 100)), why);
    }

    private static DealScore.Component missing(String key, String label, int weight, String why) {
        return new DealScore.Component(key, label, weight, null, why);
    }
}
