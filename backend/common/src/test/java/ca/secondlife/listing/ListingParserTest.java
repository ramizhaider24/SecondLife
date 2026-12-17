package ca.secondlife.listing;

import static org.assertj.core.api.Assertions.assertThat;

import ca.secondlife.condition.Grade;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class ListingParserTest {
    private final ListingParser parser = new ListingParser();

    @ParameterizedTest
    @CsvSource(delimiter = '|', nullValues = "none", value = {
        "Asking $450 firm                      | 450  | CAD",
        "Price: C$1,250.00                     | 1250 | CAD",
        "US $300 shipped                       | 300  | USD",
        "Paid $900, selling for $400           | 400  | CAD",
        "380 obo                               | 380  | CAD",
        "RTX 3080 10GB great card              | none | CAD",
    })
    void extractsTheAskingPrice(String text, Double price, String currency) {
        var parsed = parser.parse(text);
        assertThat(parsed.price()).isEqualTo(price);
        assertThat(parsed.currency()).isEqualTo(currency);
    }

    @Test
    void extractsConditionWarrantyAndAccessories() {
        var p = parser.parse("Like new, 1 year warranty left. Comes with original box and receipt.");
        assertThat(p.grade()).isEqualTo(Grade.LIKE_NEW);
        assertThat(p.warrantyMonths()).isEqualTo(12);
        assertThat(p.accessories()).containsExactly("original box", "receipt");
        assertThat(parser.parse("No warranty.").warrantyMonths()).isZero();
        assertThat(parser.parse("Good condition").warrantyMonths()).isNull();
    }

    @Test
    void negatedFaultsAreNotReported() {
        var clean = parser.parse("No artifacts, never crashes, not used for mining. No broken fans.");
        assertThat(clean.findings()).isEmpty();
        assertThat(clean.signals()).doesNotContain("MINING_USE");
    }

    @Test
    void reportsFaultsAndWarningSignals() {
        var p = parser.parse("One fan is broken and it crashes sometimes. Used for mining. "
                + "Sold as-is, shipping only, payment by gift card.");
        assertThat(p.findings()).containsKeys("fans", "stability");
        assertThat(p.signals()).contains("PAYMENT_RISK", "REMOTE_ONLY", "UNTESTED", "MINING_USE");
    }

    @Test
    void readsBatteryHealth() {
        assertThat(parser.parse("Battery health 87%").batteryHealthPct()).isEqualTo(87);
    }

    @Test
    void descriptionFingerprintIgnoresFormatting() {
        assertThat(Fingerprints.description("RTX 3080!  Great card."))
                .isEqualTo(Fingerprints.description("rtx 3080 great CARD"))
                .isNotEqualTo(Fingerprints.description("rtx 3070 great card"));
    }
}
