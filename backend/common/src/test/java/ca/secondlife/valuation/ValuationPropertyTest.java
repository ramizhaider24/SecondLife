package ca.secondlife.valuation;

import static ca.secondlife.TestData.NOW;
import static ca.secondlife.TestData.obs;
import static org.assertj.core.api.Assertions.assertThat;

import ca.secondlife.catalog.Category;
import ca.secondlife.condition.CategoryRules;
import ca.secondlife.condition.CheckState;
import ca.secondlife.condition.Condition;
import ca.secondlife.condition.Finding;
import ca.secondlife.condition.Grade;
import ca.secondlife.condition.Provenance;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import net.jqwik.api.Arbitraries;
import net.jqwik.api.Arbitrary;
import net.jqwik.api.ForAll;
import net.jqwik.api.Property;
import net.jqwik.api.Provide;

class ValuationPropertyTest {
    private final ValuationEngine engine = new ValuationEngine();
    private final CategoryRules gpu = CategoryRules.forCategory(Category.GPU);

    @Provide
    Arbitrary<List<Observation>> markets() {
        return Arbitraries.integers().between(20, 5000).list().ofMinSize(3).ofMaxSize(30).map(prices -> {
            List<Observation> out = new ArrayList<>();
            for (int i = 0; i < prices.size(); i++) {
                out.add(obs("p" + i, prices.get(i), i % 90));
            }
            return out;
        });
    }

    @Property
    void valueStaysInsideItsRangeAndTheObservedPrices(@ForAll("markets") List<Observation> market) {
        Valuation v = engine.value(gpu, Condition.of(Grade.GOOD), market, "ON", null, NOW);
        if (v.status() == Valuation.Status.OK) {
            double min = market.stream().mapToDouble(Observation::priceCad).min().orElseThrow();
            double max = market.stream().mapToDouble(Observation::priceCad).max().orElseThrow();
            assertThat(v.fairValueCad()).isBetween(min - 0.01, max + 0.01);
            assertThat(v.lowCad()).isLessThanOrEqualTo(v.fairValueCad());
            assertThat(v.highCad()).isGreaterThanOrEqualTo(v.fairValueCad());
            assertThat(v.maxRecommendedCad()).isLessThanOrEqualTo(v.fairValueCad());
            assertThat(v.confidence()).isBetween(0.0, 1.0);
        }
    }

    @Property
    void addingAFaultNeverRaisesTheValue(@ForAll("markets") List<Observation> market,
                                         @ForAll Grade grade,
                                         @ForAll("checkKeys") String key) {
        Condition clean = new Condition(grade, Provenance.USER_VERIFIED, Map.of(), 6, List.of(), null);
        Condition faulty = new Condition(grade, Provenance.USER_VERIFIED,
                Map.of(key, new Finding(CheckState.FAULT, Provenance.USER_VERIFIED, null)), 6, List.of(), null);
        Valuation a = engine.value(gpu, clean, market, "ON", null, NOW);
        Valuation b = engine.value(gpu, faulty, market, "ON", null, NOW);
        if (a.status() == Valuation.Status.OK) {
            assertThat(b.fairValueCad()).isLessThanOrEqualTo(a.fairValueCad());
            assertThat(b.fairValueCad()).isGreaterThanOrEqualTo(0);
        }
    }

    @Provide
    Arbitrary<String> checkKeys() {
        return Arbitraries.of(gpu.checks().stream().map(c -> c.key()).toList());
    }

    @Property
    void orderOfComparablesDoesNotMatter(@ForAll("markets") List<Observation> market) {
        List<Observation> reversed = new ArrayList<>(market);
        java.util.Collections.reverse(reversed);
        assertThat(engine.value(gpu, Condition.of(Grade.GOOD), reversed, "ON", null, NOW).fairValueCad())
                .isEqualTo(engine.value(gpu, Condition.of(Grade.GOOD), market, "ON", null, NOW).fairValueCad());
    }

    @Property
    void weightedMedianWithEqualWeightsMatchesMedian(@ForAll("markets") List<Observation> market) {
        double[] prices = market.stream().mapToDouble(Observation::priceCad).toArray();
        double[] weights = java.util.stream.DoubleStream.generate(() -> 1).limit(prices.length).toArray();
        assertThat(Stats.weightedQuantile(prices, weights, 0.5))
                .isCloseTo(Stats.median(prices), org.assertj.core.api.Assertions.within(1e-9));
    }
}
