package ca.secondlife.analysis;

import static ca.secondlife.TestData.CATALOG;
import static ca.secondlife.TestData.CLOCK;
import static ca.secondlife.TestData.FX;
import static ca.secondlife.TestData.NOW;
import static ca.secondlife.TestData.RTX_3080;
import static ca.secondlife.TestData.obs;
import static org.assertj.core.api.Assertions.assertThat;

import ca.secondlife.condition.Condition;
import ca.secondlife.condition.Grade;
import ca.secondlife.deal.RiskFlag;
import ca.secondlife.valuation.Observation;
import ca.secondlife.valuation.Valuation;
import java.util.List;
import org.junit.jupiter.api.Test;

class AnalyzerTest {
    private final Analyzer analyzer = new Analyzer(CATALOG, FX, CLOCK);
    private final List<Observation> market = java.util.stream.IntStream.range(0, 8)
            .mapToObj(i -> obs("c" + i, 400, i)).toList();

    private Report analyze(String description, Double price, List<Observation> comparables) {
        Listing listing = new Listing("l1", RTX_3080, "RTX 3080 10GB", description, price, "CAD", null, "manual",
                "ON", Observation.Dataset.REAL, null, null, null, null, List.of(), NOW);
        return analyzer.analyze("r1", listing, id -> id.equals(RTX_3080) ? comparables : List.of(), 0, 0, 1);
    }

    @Test
    void producesAFullReport() {
        Report r = analyze("Good condition, works great.", 380.0, market);
        assertThat(r.valuation().fairValueCad()).isEqualTo(400);
        assertThat(r.deal().score()).isBetween(50, 100);
        assertThat(r.condition().grade()).isEqualTo(Grade.GOOD);
        assertThat(r.negotiation().openingOfferCad()).isLessThanOrEqualTo(r.negotiation().targetCad());
        assertThat(r.negotiation().targetCad()).isLessThanOrEqualTo(r.negotiation().maximumCad());
        assertThat(r.negotiation().maximumCad()).isLessThanOrEqualTo(380);
        assertThat(r.checklist()).isNotEmpty();
    }

    @Test
    void cheaperListingsScoreHigher() {
        assertThat(analyze("Good condition", 340.0, market).deal().score())
                .isGreaterThan(analyze("Good condition", 480.0, market).deal().score());
    }

    @Test
    void noScoreWithoutEnoughEvidence() {
        Report r = analyze("Good condition", 380.0, List.of());
        assertThat(r.valuation().status()).isEqualTo(Valuation.Status.INSUFFICIENT_DATA);
        assertThat(r.deal().score()).isNull();
        assertThat(r.negotiation().targetCad()).isNull();
    }

    @Test
    void demoComparablesAreNeverUsedForRealListings() {
        List<Observation> demo = market.stream().map(o -> new Observation(o.id(), o.productId(), o.priceCad(),
                o.originalPrice(), o.currency(), o.grade(), o.kind(), Observation.Dataset.DEMO, o.region(),
                o.observedAt(), o.source(), o.url(), o.fingerprint())).toList();
        assertThat(analyze("Good", 380.0, demo).valuation().status()).isEqualTo(Valuation.Status.INSUFFICIENT_DATA);
    }

    @Test
    void highRiskCapsTheScore() {
        Report r = analyze("Like new. Payment by gift card only.", 150.0, market);
        assertThat(r.risks()).extracting(RiskFlag::code).contains("PAYMENT_RISK", "PRICE_FAR_BELOW");
        assertThat(r.deal().score()).isLessThanOrEqualTo(45);
    }

    @Test
    void contradictoryMemorySizeIsFlagged() {
        assertThat(analyze("This 16GB card is great", 380.0, market).risks())
                .extracting(RiskFlag::code).contains("SPEC_CONTRADICTION");
    }

    @Test
    void systemMemoryIsNotMistakenForGraphicsMemory() {
        assertThat(analyze("Came out of a PC with 32GB RAM and a 16GB DDR4 kit", 380.0, market).risks())
                .extracting(RiskFlag::code).doesNotContain("SPEC_CONTRADICTION");
    }

    @Test
    void userInputOverridesTheSellersText() {
        var merged = Analyzer.merge(Condition.of(Grade.POOR),
                new ca.secondlife.listing.ListingParser().parse("Like new, 6 months warranty"));
        assertThat(merged.grade()).isEqualTo(Grade.POOR);
        assertThat(merged.warrantyMonths()).isEqualTo(6);
    }

    @Test
    void foreignPricesAreConvertedToCad() {
        Listing listing = new Listing("l2", RTX_3080, "RTX 3080", "", 300.0, "USD", null, "manual", "ON",
                Observation.Dataset.REAL, null, null, null, null, List.of(), NOW);
        assertThat(analyzer.analyze("r2", listing, id -> List.of(), 0, 0, 1).askingCad()).isEqualTo(420);
    }
}
