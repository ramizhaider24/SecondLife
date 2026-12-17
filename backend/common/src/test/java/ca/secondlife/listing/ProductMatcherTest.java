package ca.secondlife.listing;

import static ca.secondlife.TestData.CATALOG;
import static org.assertj.core.api.Assertions.assertThat;

import ca.secondlife.catalog.Category;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.api.Test;

class ProductMatcherTest {
    private final ProductMatcher matcher = new ProductMatcher(CATALOG);

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "EVGA RTX 3080 10GB FTW3, barely used | gpu-nvidia-geforce-rtx-3080-10gb",
        "rtx3080ti founders 12gb               | gpu-nvidia-geforce-rtx-3080-ti-12gb",
        "MSI GeForce RTX 4070 SUPER            | gpu-nvidia-geforce-rtx-4070-super-12gb",
        "Zotac 4070 Ti Super 16GB              | gpu-nvidia-geforce-rtx-4070-ti-super-16gb",
        "XFX Radeon RX 7900XTX 24gb            | gpu-amd-radeon-rx-7900-xtx-24gb",
        "Sapphire RX 6800 XT Nitro+            | gpu-amd-radeon-rx-6800-xt-16gb",
        "ASUS RTX 5070 12 GB                   | gpu-nvidia-geforce-rtx-5070-12gb",
        "Intel Arc B580 12GB                   | gpu-intel-arc-b580-12gb",
        "AMD Ryzen 7 7800X3D boxed             | cpu-amd-ryzen-7-7800x3d",
        "Ryzen 5 5600X                         | cpu-amd-ryzen-5-5600x",
        "Intel Core i5-12400F                  | cpu-intel-core-i5-12400f",
        "i7 13700K used                        | cpu-intel-core-i7-13700k",
    })
    void matchesTheExactModel(String text, String expected) {
        var matches = matcher.match(text, null);
        assertThat(matches).isNotEmpty();
        assertThat(matches.getFirst().productId()).isEqualTo(expected);
        assertThat(matches.getFirst().confidence()).isGreaterThanOrEqualTo(0.75);
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "gaming chair, great condition", "selling for 580 dollars", "Nokia 3310 brick phone", "RTX 9999",
    })
    void doesNotInventAMatch(String text) {
        assertThat(matcher.match(text, null)).isEmpty();
    }

    @Test
    void suffixMustMatchExactly() {
        assertThat(matcher.match("RTX 3080 Ti", Category.GPU)).extracting(ProductMatcher.Match::productId)
                .containsExactly("gpu-nvidia-geforce-rtx-3080-ti-12gb");
    }

    @Test
    void unstatedMemorySizeIsReportedAsAmbiguous() {
        var matches = matcher.match("RTX 3060 for sale", Category.GPU);
        assertThat(matches).hasSizeGreaterThan(1);
        assertThat(matches.getFirst().confidence()).isLessThan(0.75);
    }
}
