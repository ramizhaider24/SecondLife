package ca.secondlife.analysis;

import ca.secondlife.catalog.PerformanceIndex;
import ca.secondlife.condition.Condition;
import ca.secondlife.valuation.Observation;
import java.time.Instant;
import java.util.List;

/** A listing the user asked to have analysed. */
public record Listing(String id, String productId, String title, String description, Double askingPrice,
                      String currency, String url, String source, String region, Observation.Dataset dataset,
                      Condition condition, PerformanceIndex.Workload workload, Double minVramGb,
                      Double budgetCad, List<String> imageIds, Instant createdAt) {
}
