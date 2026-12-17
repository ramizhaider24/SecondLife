package ca.secondlife.analysis;

import ca.secondlife.advice.Negotiation;
import ca.secondlife.catalog.Product;
import ca.secondlife.condition.Check;
import ca.secondlife.condition.Condition;
import ca.secondlife.deal.DealScore;
import ca.secondlife.deal.RiskFlag;
import ca.secondlife.valuation.Observation;
import ca.secondlife.valuation.Valuation;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public record Report(String id, Listing listing, Product product, double matchConfidence, Condition condition,
                     Double askingCad, Valuation valuation, DealScore deal, List<RiskFlag> risks,
                     Negotiation negotiation, List<Check> checklist, List<Alternative> alternatives,
                     Map<String, Object> provenance, int version, Instant createdAt) {

    public record Alternative(String productId, String name, double performanceIndex, double relativePerformance,
                              Double priceCad, String priceBasis) {
    }

    public Observation.Dataset dataset() {
        return listing.dataset();
    }
}
