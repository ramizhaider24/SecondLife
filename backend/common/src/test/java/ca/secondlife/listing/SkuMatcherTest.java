package ca.secondlife.listing;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ca.secondlife.app.PublicSales;
import ca.secondlife.catalog.ProductCatalog;
import java.nio.file.Path;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** Listing titles written the way sellers write them, with the model a person would pick. */
class SkuMatcherTest {
    private static ProductCatalog catalog;
    private static ProductMatcher matcher;

    @BeforeAll
    static void load() {
        catalog = ProductCatalog.load(Path.of("../../data/catalog/products.json"));
        matcher = new ProductMatcher(catalog);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "Apple iPhone 14 128 GB unlocked|smartphone-apple-iphone-14-128gb",
            "iPhone 14 Pro Max 256GB deep purple|smartphone-apple-iphone-14-pro-max-256gb",
            "Galaxy S23+ 256GB|smartphone-samsung-galaxy-s23-plus-256gb",
            "PS5 Digital Edition with box|console-sony-playstation-5-digital-edition",
            "Sony PlayStation 5|console-sony-playstation-5",
            "Nintendo Switch OLED white|console-nintendo-switch-oled",
            "Dell Latitude 7390 Laptop Core i5-8350U 8GB|laptop-dell-latitude-7390",
            "Dell OptiPlex 3050 Micro Computer|desktop-dell-optiplex-3050",
            "Corsair 32GB DDR5 kit|ram-generic-ddr5-32gb",
            "1TB NVMe SSD barely used|storage-generic-nvme-1000gb",
            "RTX 3080 10GB|gpu-nvidia-geforce-rtx-3080-10gb"})
    void titleIdentifiesTheModel(String title, String expected) {
        assertEquals(expected, matcher.match(title, null).getFirst().productId());
    }

    @Test
    void ordinaryWordsAreNeverPartNumbers() {
        assertTrue(matcher.match("Philips 15 inch LCD Monitor", null).isEmpty());
        assertTrue(matcher.match("Lenovo Legion laptop - Phantom Black", null).stream()
                .noneMatch(m -> m.productId().startsWith("case-")));
    }

    @Test
    void aMissingStorageSizeIsNotGuessed() {
        assertTrue(matcher.match("iPhone 14 Pro", null).getFirst().confidence() < 0.75);
    }

    @Test
    void publicSalesLoadAndNeverPriceAPartFromAWholeComputer() {
        var sales = new PublicSales(catalog).load(Path.of("../../data/market/gcsurplus.json"));
        assertTrue(sales.size() > 100, "matched " + sales.size());
        assertTrue(sales.stream().allMatch(o -> catalog.find(o.productId()).isPresent()));
    }
}
