package ca.secondlife.api;

import ca.secondlife.catalog.PerformanceIndex;
import ca.secondlife.condition.Condition;
import ca.secondlife.valuation.Observation;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.util.List;

final class Requests {
    private Requests() {
    }

    record Parse(@Size(max = 200) String title, @Size(max = 20_000) String text) {
    }

    record Analyse(@NotBlank String productId, @Size(max = 200) String title, @Size(max = 20_000) String description,
                   @Positive Double askingPrice, @Pattern(regexp = "CAD|USD|EUR|GBP") String currency,
                   @Size(max = 2000) @Pattern(regexp = "https?://.*|") String url, @Size(max = 60) String source,
                   @Size(max = 10) String region, Observation.Dataset dataset, Condition condition,
                   PerformanceIndex.Workload workload, @PositiveOrZero Double minVramGb, @Positive Double budgetCad,
                   @Size(max = 8) List<String> imageIds) {
    }

    record Reassess(@NotNull Condition condition) {
    }

    record AddObservation(@Positive @NotNull Double price, String currency, String condition, String kind,
                          String date, @Size(max = 10) String region, @Size(max = 60) String source,
                          @Size(max = 2000) String url) {
    }
}
