package ca.secondlife.app;

import static ca.secondlife.TestData.CATALOG;
import static ca.secondlife.TestData.FX;
import static ca.secondlife.TestData.NOW;
import static ca.secondlife.TestData.RTX_3080;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import ca.secondlife.condition.Grade;
import ca.secondlife.valuation.Observation;
import org.junit.jupiter.api.Test;

class ComparableImportTest {
    private final ComparableImport importer = new ComparableImport(CATALOG, FX);

    @Test
    void readsQuotedCsvAndConvertsCurrency() {
        var result = importer.parse("""
                title,price,currency,condition,kind,date,source
                "RTX 3080 10GB","$1,000",usd,like new,sold,2026-05-01,"shop, ""A""\"
                """, NOW);
        assertThat(result.rejected()).isEmpty();
        var row = result.accepted().getFirst();
        assertThat(row.productId()).isEqualTo(RTX_3080);
        assertThat(row.priceCad()).isEqualTo(1400);
        assertThat(row.grade()).isEqualTo(Grade.LIKE_NEW);
        assertThat(row.kind()).isEqualTo(Observation.Kind.SOLD);
        assertThat(row.dataset()).isEqualTo(Observation.Dataset.REAL);
        assertThat(row.source()).isEqualTo("shop, \"A\"");
    }

    @Test
    void reportsBadRowsWithoutDroppingGoodOnes() {
        var result = importer.parse("""
                [{"productId":"%s","price":400},
                 {"productId":"%s","price":-1},
                 {"title":"a mystery box","price":10},
                 {"price":10},
                 {"productId":"%s","price":400,"date":"2027-01-01"}]
                """.formatted(RTX_3080, RTX_3080, RTX_3080), NOW);
        assertThat(result.accepted()).hasSize(1);
        assertThat(result.rejected()).extracting(ComparableImport.Rejected::row).containsExactly(2, 3, 4, 5);
    }

    @Test
    void sameRowHasTheSameIdentitySoReimportingIsHarmless() {
        String csv = "productId,price,date\n" + RTX_3080 + ",400,2026-05-01\n";
        assertThat(importer.parse(csv, NOW).accepted().getFirst().id())
                .isEqualTo(importer.parse(csv, NOW.plusSeconds(3600)).accepted().getFirst().id());
    }

    @Test
    void refusesOversizedAndMalformedFiles() {
        assertThatThrownBy(() -> importer.parse("price\n" + "1\n".repeat(ComparableImport.MAX_ROWS + 1), NOW))
                .hasMessageContaining("at most");
        assertThatThrownBy(() -> importer.parse("a,b\n\"open", NOW)).hasMessageContaining("unterminated");
    }

    @Test
    void theSameListingSavedTwiceIsOneEntry() {
        var importer = new ComparableImport(ca.secondlife.TestData.CATALOG, ca.secondlife.TestData.FX);
        var row = java.util.Map.of("productid", "gpu-nvidia-geforce-rtx-3080-10gb", "price", "400",
                "url", "https://a.example/1");
        var morning = importer.row(row, java.time.Instant.parse("2026-06-01T08:00:00Z"));
        var evening = importer.row(row, java.time.Instant.parse("2026-06-01T20:00:00Z"));
        var nextWeek = importer.row(row, java.time.Instant.parse("2026-06-08T08:00:00Z"));
        org.junit.jupiter.api.Assertions.assertEquals(morning, evening);
        org.junit.jupiter.api.Assertions.assertEquals(morning.fingerprint(), nextWeek.fingerprint());
        org.junit.jupiter.api.Assertions.assertNotEquals(morning.id(), nextWeek.id());
    }
}
