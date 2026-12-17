package ca.secondlife.deal;

import static ca.secondlife.TestData.CATALOG;
import static ca.secondlife.TestData.FX;
import static ca.secondlife.TestData.RTX_3080;
import static org.assertj.core.api.Assertions.assertThat;

import ca.secondlife.catalog.Product;
import ca.secondlife.condition.CategoryRules;
import ca.secondlife.condition.Check;
import ca.secondlife.condition.CheckState;
import ca.secondlife.condition.Condition;
import ca.secondlife.condition.Finding;
import ca.secondlife.condition.Grade;
import ca.secondlife.condition.Provenance;
import ca.secondlife.valuation.Valuation;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** Pins the published arithmetic of deal-score-v1. */
class DealScorerTest {
    private final Product product = CATALOG.require(RTX_3080);
    private final CategoryRules rules = CategoryRules.forCategory(product.category());
    private final DealScorer scorer = new DealScorer();
    private final LocalDate today = product.launchDate().plusDays(1461); // four years

    private static Valuation valued(double fair, Valuation.Level level) {
        return new Valuation(Valuation.Status.OK, fair, fair * 0.9, fair * 1.1, fair * 0.9, fair, 0.0, 0.8, level,
                10, 0, "m", List.of(), List.of());
    }

    private Condition condition(Grade grade, Integer warranty, Map<String, Finding> findings) {
        return new Condition(grade, Provenance.USER_VERIFIED, findings, warranty, List.of(), null);
    }

    private Map<String, Finding> all(CheckState state) {
        Map<String, Finding> out = new LinkedHashMap<>();
        rules.checks().forEach(c -> out.put(c.key(), new Finding(state, Provenance.USER_VERIFIED, null)));
        return out;
    }

    private DealScore score(Condition condition, Double asking, List<RiskFlag> risks, DealScorer.Use use) {
        return scorer.score(product, rules, condition, valued(400, Valuation.Level.HIGH), asking, risks, use,
                CATALOG, FX, today);
    }

    private static Integer points(DealScore score, String key) {
        return score.components().stream().filter(c -> c.key().equals(key)).findFirst().orElseThrow().points();
    }

    @ParameterizedTest
    @CsvSource({"400,65", "360,83", "440,47", "100,100", "900,0"})
    void priceComponent(double asking, int expected) {
        assertThat(points(score(condition(Grade.GOOD, null, Map.of()), asking, List.of(), null), "price"))
                .isEqualTo(expected);
    }

    @ParameterizedTest
    @CsvSource({"NEW_SEALED,100", "LIKE_NEW,92", "GOOD,80", "FAIR,58", "POOR,35", "FOR_PARTS,8", "UNKNOWN,55"})
    void conditionBasePerGrade(Grade grade, int expected) {
        assertThat(points(score(condition(grade, null, all(CheckState.OK)), 400.0, List.of(), null), "condition"))
                .isEqualTo(expected);
    }

    @Test
    void faultsAndUnknownsReduceCondition() {
        String key = rules.checks().getFirst().key();
        var oneFault = all(CheckState.OK);
        oneFault.put(key, new Finding(CheckState.FAULT, Provenance.USER_VERIFIED, null));
        assertThat(points(score(condition(Grade.GOOD, null, oneFault), 400.0, List.of(), null), "condition"))
                .isEqualTo(65);
        assertThat(points(score(condition(Grade.GOOD, null, Map.of()), 400.0, List.of(), null), "condition"))
                .isEqualTo(80 - 3 * rules.checks().size());
        assertThat(points(score(condition(Grade.UNKNOWN, null, Map.of()), 400.0, List.of(), null), "condition"))
                .isNull();
    }

    @ParameterizedTest
    @CsvSource({"0,30", "6,69", "12,78", "60,100"})
    void warrantyComponent(int months, int expected) {
        assertThat(points(score(condition(Grade.GOOD, months, Map.of()), 400.0, List.of(), null), "warranty"))
                .isEqualTo(expected);
    }

    @Test
    void lifeRepairsAndSuitability() {
        Check repairable = rules.checks().stream().filter(c -> c.repairCostCad() != null).findFirst().orElseThrow();
        var findings = Map.of(repairable.key(), new Finding(CheckState.FAULT, Provenance.USER_VERIFIED, 40.0));
        DealScore score = score(condition(Grade.GOOD, null, findings), 400.0, List.of(),
                new DealScorer.Use(null, 16.0, 300.0));
        assertThat(points(score, "life")).isEqualTo((int) Math.round(100 * (1 - 4 / rules.expectedLifeYears())));
        assertThat(points(score, "repairs")).isEqualTo(80); // 100 - 200 * 40 / 400
        assertThat(points(score, "suitability")).isZero(); // too little memory and over budget
        var fits = score(condition(Grade.GOOD, null, Map.of()), 250.0, List.of(), new DealScorer.Use(null, 8.0, 300.0));
        assertThat(points(fits, "suitability")).isEqualTo(100);
        assertThat(points(fits, "repairs")).isEqualTo(100);
        assertThat(points(score(condition(Grade.GOOD, null, Map.of()), 400.0, List.of(), null), "suitability")).isNull();
    }

    @Test
    void risksArePenalisedBySeverityAndHighRiskCapsTheScore() {
        var low = new RiskFlag("a", RiskFlag.Severity.LOW, "t", "e");
        var medium = new RiskFlag("b", RiskFlag.Severity.MEDIUM, "t", "e");
        var high = new RiskFlag("c", RiskFlag.Severity.HIGH, "t", "e");
        Condition great = condition(Grade.NEW_SEALED, 36, all(CheckState.OK));
        assertThat(points(score(great, 200.0, List.of(low, medium), null), "risk")).isEqualTo(73);
        DealScore capped = score(great, 200.0, List.of(high), null);
        assertThat(capped.score()).isEqualTo(45);
        assertThat(capped.caps()).singleElement().asString().contains("45");
        assertThat(capped.verdict()).isEqualTo("Negotiate first");
    }

    @Test
    void aCriticalFaultCapsAtThirty() {
        Check critical = rules.checks().stream().filter(Check::critical).findFirst().orElseThrow();
        var findings = all(CheckState.OK);
        findings.put(critical.key(), new Finding(CheckState.FAULT, Provenance.USER_VERIFIED, null));
        DealScore score = score(condition(Grade.NEW_SEALED, 36, findings), 100.0, List.of(), null);
        assertThat(score.score()).isEqualTo(30);
        assertThat(score.verdict()).isEqualTo("Avoid");
    }

    @Test
    void totalIsTheWeightedMeanOfScoredComponentsOnly() {
        DealScore score = score(condition(Grade.GOOD, null, Map.of()), 400.0, List.of(), null);
        var scored = score.components().stream().filter(c -> c.points() != null).toList();
        double mean = scored.stream().mapToDouble(c -> c.points() * c.weight()).sum()
                / scored.stream().mapToInt(DealScore.Component::weight).sum();
        assertThat(score.score()).isEqualTo((int) Math.round(mean));
        assertThat(score.components().stream().mapToInt(DealScore.Component::weight).sum()).isEqualTo(100);
    }

    @Test
    void noPriceMeansNoScoreAndLowConfidenceIsFlagged() {
        DealScore unpriced = score(condition(Grade.GOOD, 6, Map.of()), null, List.of(), null);
        assertThat(unpriced.score()).isNull();
        assertThat(unpriced.provisional()).isTrue();
        DealScore low = scorer.score(product, rules, condition(Grade.GOOD, 6, Map.of()),
                valued(400, Valuation.Level.LOW), 300.0, List.of(), null, CATALOG, FX, today);
        assertThat(low.provisional()).isTrue();
        assertThat(low.verdict()).contains("provisional");
    }
}
