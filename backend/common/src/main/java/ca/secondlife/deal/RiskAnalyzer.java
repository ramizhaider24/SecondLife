package ca.secondlife.deal;

import ca.secondlife.catalog.Category;
import ca.secondlife.catalog.Product;
import ca.secondlife.condition.Condition;
import ca.secondlife.condition.Grade;
import ca.secondlife.deal.RiskFlag.Severity;
import ca.secondlife.listing.ParsedListing;
import ca.secondlife.listing.ProductMatcher;
import ca.secondlife.valuation.Valuation;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/** Deterministic, explainable risk indicators. A flag is a prompt to verify, not an accusation. */
public final class RiskAnalyzer {

    /** Memory sizes in the text, ignoring ones that describe system RAM or storage. */
    private static Set<Integer> graphicsMemory(String text) {
        return ProductMatcher.memorySizes(text.replaceAll(
                "(?i)\\b\\d{1,3}\\s?gb\\s*(of\\s+)?(system\\s+)?(ram\\b|ddr\\d|ssd|storage|memory stick|hdd)", " "));
    }

    public List<RiskFlag> analyze(Product product, String title, String description, Condition condition,
                                  ParsedListing parsed, Valuation valuation, Double askingCad,
                                  int duplicateDescriptions, int reusedImages, double matchConfidence,
                                  LocalDate today) {
        List<RiskFlag> flags = new ArrayList<>();
        if (valuation.status() == Valuation.Status.OK && askingCad != null) {
            double ratio = askingCad / valuation.fairValueCad();
            if (ratio < 0.6) {
                flags.add(new RiskFlag("PRICE_FAR_BELOW", Severity.HIGH, "Price far below comparable items",
                        "Asking price is " + Math.round((1 - ratio) * 100) + "% under estimated value. "
                                + "Confirm the item exists and works before paying."));
            } else if (ratio < 0.75) {
                flags.add(new RiskFlag("PRICE_BELOW", Severity.MEDIUM, "Unusually low price",
                        "Asking price is " + Math.round((1 - ratio) * 100) + "% under estimated value."));
            }
        }
        if (product.category() == Category.GPU) {
            Set<Integer> stated = graphicsMemory(title + " " + description);
            int actual = product.spec("vramGb").intValue();
            if (stated.stream().anyMatch(size -> size != actual)) {
                flags.add(new RiskFlag("SPEC_CONTRADICTION", Severity.HIGH, "Memory size contradicts the model",
                        "The listing mentions " + stated + " GB but " + product.displayName() + " has " + actual + " GB."));
            }
        }
        if (matchConfidence < 0.6) {
            flags.add(new RiskFlag("MODEL_UNCERTAIN", Severity.MEDIUM, "Exact model is uncertain",
                    "The listing text does not clearly identify this product."));
        }
        if (parsed.signals().contains("PAYMENT_RISK")) {
            flags.add(new RiskFlag("PAYMENT_RISK", Severity.HIGH, "Risky payment method requested",
                    "Gift cards, wire transfers, crypto or deposits are hard to reverse. Pay on inspection."));
        }
        if (parsed.signals().contains("REMOTE_ONLY")) {
            flags.add(new RiskFlag("REMOTE_ONLY", Severity.MEDIUM, "Cannot inspect in person",
                    "The seller indicates shipping only or no meet-up."));
        }
        if (parsed.signals().contains("UNTESTED")) {
            flags.add(new RiskFlag("UNTESTED", Severity.MEDIUM, "Sold untested or as-is",
                    "Assume it may not work unless demonstrated."));
        }
        if (parsed.signals().contains("MINING_USE")) {
            flags.add(new RiskFlag("MINING_USE", Severity.LOW, "Mining use mentioned",
                    "Check fans and temperatures carefully; long continuous load wears cooling parts."));
        }
        if (condition.grade() == Grade.UNKNOWN) {
            flags.add(new RiskFlag("CONDITION_MISSING", Severity.LOW, "Condition not described",
                    "Ask the seller about the condition."));
        }
        Integer warranty = condition.warrantyMonths();
        if (warranty != null && warranty > 0 && product.launchDate() != null) {
            long sinceLaunch = ChronoUnit.MONTHS.between(product.launchDate(), today);
            if (warranty > 60 || (warranty > 36 && sinceLaunch > 24)) {
                flags.add(new RiskFlag("WARRANTY_DOUBTFUL", Severity.MEDIUM, "Warranty claim looks long",
                        warranty + " months remaining is unusual for a product launched " + sinceLaunch
                                + " months ago. Ask for proof of purchase."));
            }
        }
        if (duplicateDescriptions > 0) {
            flags.add(new RiskFlag("DUPLICATE_TEXT", Severity.LOW, "Description seen before",
                    "The same description appears in " + duplicateDescriptions + " other imported listing(s)."));
        }
        if (reusedImages > 0) {
            flags.add(new RiskFlag("REUSED_IMAGE", Severity.MEDIUM, "Photo seen before",
                    reusedImages + " uploaded photo(s) closely match photos from other listings."));
        }
        return List.copyOf(flags);
    }
}
