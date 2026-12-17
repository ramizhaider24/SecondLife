package ca.secondlife.valuation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ca.secondlife.catalog.Category;
import ca.secondlife.condition.CategoryRules;
import ca.secondlife.condition.Condition;
import ca.secondlife.condition.Grade;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Scenarios whose expected outcome follows from the stated policy, not from the implementation. */
class EvidenceTest {
    private static final Instant NOW = Instant.parse("2026-06-01T12:00:00Z");
    private final ValuationEngine engine = new ValuationEngine();
    private final CategoryRules rules = CategoryRules.forCategory(Category.GPU);

    private static List<Observation> at(int daysAgo, double... prices) {
        List<Observation> out = new ArrayList<>();
        for (double price : prices) {
            out.add(new Observation("o" + daysAgo + "-" + out.size() + "-" + price, "p", price, price, "CAD",
                    Grade.GOOD, Observation.Kind.SOLD, Observation.Dataset.REAL, null,
                    NOW.minus(Duration.ofDays(daysAgo)), "test", null, null));
        }
        return out;
    }

    private Valuation value(Grade grade, List<Observation> comps) {
        return engine.value(rules, Condition.of(grade), comps, null, null, NOW);
    }

    @Test
    void onlyOldSalesGiveALowConfidenceHistoricalEstimateBelowTheOldPrice() {
        Valuation v = value(Grade.GOOD, at(540, 300, 300, 300, 300, 300, 300));
        assertTrue(v.evidence().historical());
        assertTrue(v.fairValueCad() < 300);
        assertTrue(v.confidence() <= 0.35);
    }

    @Test
    void enoughRecentSalesIgnoreTheOldOnes() {
        List<Observation> comps = at(10, 200, 205, 210);
        comps.addAll(at(540, 900, 900, 900, 900));
        Valuation v = value(Grade.GOOD, comps);
        assertEquals(3, v.comparableCount());
        assertTrue(!v.evidence().historical() && v.fairValueCad() < 220);
    }

    @Test
    void unknownConditionIsLessCertainThanAStatedGoodOne() {
        List<Observation> comps = at(10, 400, 405, 410, 395, 400, 402, 398, 401, 399, 403);
        Valuation stated = value(Grade.GOOD, comps);
        Valuation unknown = value(Grade.UNKNOWN, comps);
        assertTrue(unknown.confidence() < stated.confidence());
        assertTrue(unknown.lowCad() < stated.lowCad());
        assertTrue(unknown.maxRecommendedCad() < stated.maxRecommendedCad());
    }
}
