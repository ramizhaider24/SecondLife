package ca.secondlife.valuation;

import static ca.secondlife.TestData.NOW;
import static ca.secondlife.TestData.obs;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import ca.secondlife.catalog.Category;
import ca.secondlife.condition.CategoryRules;
import ca.secondlife.condition.CheckState;
import ca.secondlife.condition.Condition;
import ca.secondlife.condition.Finding;
import ca.secondlife.condition.Grade;
import ca.secondlife.condition.Provenance;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ValuationEngineTest {
    private final ValuationEngine engine = new ValuationEngine();
    private final CategoryRules gpu = CategoryRules.forCategory(Category.GPU);
    private final List<Observation> market =
            List.of(obs("a", 380, 1), obs("b", 400, 1), obs("c", 400, 1), obs("d", 400, 1), obs("e", 420, 1));

    private Valuation value(Condition condition, List<Observation> observations) {
        return engine.value(gpu, condition, observations, "ON", 450.0, NOW);
    }

    private static Condition with(Grade grade, Map<String, Finding> findings, Integer warranty) {
        return new Condition(grade, Provenance.USER_VERIFIED, findings, warranty, List.of(), null);
    }

    private static Finding fault(Double repairCost) {
        return new Finding(CheckState.FAULT, Provenance.USER_VERIFIED, repairCost);
    }

    @Test
    void medianOfComparablesForAGoodItem() {
        Valuation v = value(Condition.of(Grade.GOOD), market);
        assertThat(v.status()).isEqualTo(Valuation.Status.OK);
        assertThat(v.fairValueCad()).isEqualTo(400);
        assertThat(v.differenceCad()).isEqualTo(50);
        assertThat(v.lowCad()).isLessThan(400);
        assertThat(v.highCad()).isGreaterThan(400);
        assertThat(v.maxRecommendedCad()).isBetween(300.0, 399.99);
        assertThat(v.comparableCount()).isEqualTo(5);
    }

    @Test
    void refusesToPriceWithTooFewComparables() {
        Valuation v = value(Condition.of(Grade.GOOD), market.subList(0, 2));
        assertThat(v.status()).isEqualTo(Valuation.Status.INSUFFICIENT_DATA);
        assertThat(v.fairValueCad()).isNull();
        assertThat(v.confidenceLevel()).isEqualTo(Valuation.Level.NONE);
    }

    @Test
    void ignoresStaleFutureAndDuplicateObservations() {
        Valuation v = value(Condition.of(Grade.GOOD),
                List.of(obs("a", 400, 1), obs("a", 400, 1), obs("b", 400, 400), obs("c", 400, -2), obs("d", 400, 3)));
        assertThat(v.status()).isEqualTo(Valuation.Status.INSUFFICIENT_DATA);
        assertThat(v.comparableCount()).isEqualTo(2);
    }

    @Test
    void excludesOutliers() {
        var noisy = new java.util.ArrayList<>(market);
        noisy.add(obs("x", 4000, 1));
        Valuation v = value(Condition.of(Grade.GOOD), noisy);
        assertThat(v.outliersExcluded()).isEqualTo(1);
        assertThat(v.fairValueCad()).isEqualTo(400);
    }

    @Test
    void comparablesAreNormalisedByTheirOwnGrade() {
        // FAIR items at 352 are equivalent to GOOD items at 400.
        var fair = List.of(obs("a", 352, 1, Grade.FAIR, Observation.Kind.SOLD),
                obs("b", 352, 1, Grade.FAIR, Observation.Kind.SOLD),
                obs("c", 352, 1, Grade.FAIR, Observation.Kind.SOLD));
        assertThat(value(Condition.of(Grade.GOOD), fair).fairValueCad()).isCloseTo(400, within(0.01));
    }

    @Test
    void recentPricesWeighMoreThanOldOnes() {
        var shifted = List.of(obs("a", 500, 200), obs("b", 500, 200), obs("c", 400, 1), obs("d", 400, 1));
        assertThat(value(Condition.of(Grade.GOOD), shifted).fairValueCad()).isLessThan(430);
    }

    @Test
    void repairCostIsDeductedOnceAndNotAlsoAsAPercentage() {
        Valuation v = value(with(Grade.GOOD, Map.of("fans", fault(null)), null), market);
        assertThat(v.fairValueCad()).isEqualTo(355); // 400 - 45
        assertThat(v.adjustments()).extracting(Adjustment::code).containsExactly("REPAIR_fans");
    }

    @Test
    void userRepairEstimateReplacesTheAssumption() {
        Valuation v = value(with(Grade.GOOD, Map.of("fans", fault(20.0)), null), market);
        assertThat(v.fairValueCad()).isEqualTo(380);
    }

    @Test
    void cosmeticFaultIsNotCountedOnTopOfAPoorGrade() {
        Valuation v = value(with(Grade.FAIR, Map.of("visual", fault(null)), null), market);
        assertThat(v.fairValueCad()).isEqualTo(352); // 400 * 0.88 only
        assertThat(v.notes()).anyMatch(n -> n.contains("already reflected"));
    }

    @Test
    void forPartsGradeAlreadyCoversFunctionalFaults() {
        Valuation v = value(with(Grade.FOR_PARTS, Map.of("artifacts", fault(null), "fans", fault(null)), 12), market);
        assertThat(v.fairValueCad()).isEqualTo(140); // 400 * 0.35
    }

    @Test
    void warrantyAddsACappedPremium() {
        assertThat(value(with(Grade.GOOD, Map.of(), 12), market).fairValueCad()).isEqualTo(414.4);
        assertThat(value(with(Grade.GOOD, Map.of(), 60), market).fairValueCad()).isEqualTo(432);
    }

    @Test
    void unverifiedCriticalChecksLowerTheRecommendedMaximum() {
        var allOk = gpu.checks().stream().collect(java.util.stream.Collectors.toMap(c -> c.key(),
                c -> new Finding(CheckState.OK, Provenance.USER_VERIFIED, null)));
        Valuation verified = value(with(Grade.GOOD, allOk, null), market);
        Valuation unverified = value(Condition.of(Grade.GOOD), market);
        assertThat(verified.maxRecommendedCad()).isGreaterThan(unverified.maxRecommendedCad());
        assertThat(verified.confidence()).isGreaterThan(unverified.confidence());
    }

    @Test
    void fewComparablesNeverGiveHighConfidence() {
        Valuation v = value(Condition.of(Grade.GOOD), market.subList(1, 4));
        assertThat(v.confidence()).isLessThanOrEqualTo(0.55);
        assertThat(v.confidenceLevel()).isNotEqualTo(Valuation.Level.HIGH);
    }

    @Test
    void manyFreshConsistentComparablesGiveHighConfidence() {
        var many = java.util.stream.IntStream.range(0, 14).mapToObj(i -> obs("m" + i, 398 + i % 5, 1)).toList();
        assertThat(value(Condition.of(Grade.GOOD), many).confidenceLevel()).isEqualTo(Valuation.Level.HIGH);
    }
}
