package ca.secondlife.compat;

import static ca.secondlife.compat.CompatibilityEngine.State.COMPATIBLE;
import static ca.secondlife.compat.CompatibilityEngine.State.INCOMPATIBLE;
import static org.junit.jupiter.api.Assertions.assertEquals;

import ca.secondlife.Json;
import ca.secondlife.catalog.Category;
import ca.secondlife.catalog.Product;
import ca.secondlife.catalog.ProductCatalog;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/**
 * Builds assembled from the imported catalog, with outcomes taken from platform rules any builder
 * knows: AM4 and AM5 do not interchange, DDR4 and DDR5 do not, and an ATX board needs an ATX case.
 */
class RealPartsCompatibilityTest {
    private static ProductCatalog catalog;
    private final CompatibilityEngine engine = new CompatibilityEngine();

    @BeforeAll
    static void load() {
        // hardware.json is CC BY-NC-SA data that is not shipped with the source; DemoPartsCompatibilityTest covers
        // the same rules on the invented demo parts. This test runs when the file has been regenerated locally.
        org.junit.jupiter.api.Assumptions.assumeTrue(
                java.nio.file.Files.exists(Path.of("../../data/catalog/hardware.json")),
                "data/catalog/hardware.json not present (run ./sl data --with-opendb)");
        catalog = ProductCatalog.load(Path.of("../../data/catalog/products.json"));
    }

    private static Part part(Category category, Predicate<Product> wanted) {
        Product p = catalog.byCategory(category).stream().filter(wanted).findFirst().orElseThrow();
        Map<String, Object> m = new LinkedHashMap<>(p.specs());
        m.keySet().retainAll(List.of("socket", "chipset", "ramType", "maxRamGb", "capacityGb", "formFactor",
                "formFactors", "m2Slots", "sataPorts", "iface"));
        m.put("id", p.id());
        m.put("category", category.name());
        m.put("name", p.displayName());
        return Json.MAPPER.convertValue(m, Part.class);
    }

    private static Part board(String chipset, String formFactor) {
        return part(Category.MOTHERBOARD, p -> chipset.equals(p.text("chipset"))
                && formFactor.equals(p.text("formFactor")));
    }

    private static Part cpu(String socket) {
        return Json.MAPPER.convertValue(Map.of("id", "x", "category", "CPU", "name", "cpu", "socket", socket,
                "series", "3000"), Part.class);
    }

    private static Part ram(String type) {
        return part(Category.RAM, p -> type.equals(p.text("ramType")) && p.spec("capacityGb") == 32);
    }

    @Test
    void am4BuildWorks() {
        assertEquals(COMPATIBLE, engine.check(List.of(cpu("AM4"), board("B550", "ATX"), ram("DDR4"),
                part(Category.CASE, p -> ((List<?>) p.specs().get("formFactors")).contains("ATX")))).state());
    }

    @Test
    void wrongSocketMemoryAndCaseAreEachRejected() {
        assertEquals(INCOMPATIBLE, engine.check(List.of(cpu("AM5"), board("B550", "ATX"))).state());
        assertEquals(INCOMPATIBLE, engine.check(List.of(board("B650", "ATX"), ram("DDR4"))).state());
        assertEquals(INCOMPATIBLE, engine.check(List.of(board("B550", "ATX"), part(Category.CASE,
                p -> List.of("ITX").equals(p.specs().get("formFactors"))))).state());
    }
}
