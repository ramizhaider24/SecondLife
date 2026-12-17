package ca.secondlife.app;

import ca.secondlife.valuation.Observation;
import ca.secondlife.valuation.Stats;
import ca.secondlife.valuation.ValuationEngine;
import java.time.Clock;
import java.time.Duration;
import java.util.OptionalDouble;

/** Current typical price of a product: median of recent comparables, or empty when there are too few. */
public class MarketPrices {
    private final MarketData market;
    private final Clock clock;

    public MarketPrices(MarketData market, Clock clock) {
        this.market = market;
        this.clock = clock;
    }

    public OptionalDouble median(String productId, Observation.Dataset dataset) {
        var cutoff = clock.instant().minus(Duration.ofDays(120));
        double[] prices = market.observations(productId).stream()
                .filter(o -> o.dataset() == dataset && o.observedAt().isAfter(cutoff))
                .mapToDouble(o -> o.priceCad() / o.grade().factor()).toArray();
        return prices.length < ValuationEngine.MIN_COMPARABLES ? OptionalDouble.empty()
                : OptionalDouble.of(Stats.round2(Stats.median(prices)));
    }
}
