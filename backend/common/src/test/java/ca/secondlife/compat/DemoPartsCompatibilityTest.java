package ca.secondlife.compat;

import static ca.secondlife.compat.CompatibilityEngine.State.COMPATIBLE;
import static ca.secondlife.compat.CompatibilityEngine.State.INCOMPATIBLE;
import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;

import ca.secondlife.Json;
import ca.secondlife.catalog.Product;
import ca.secondlife.catalog.ProductCatalog;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/**
 * The same platform rules as {@link RealPartsCompatibilityTest} (AM4 and AM5 do not interchange, DDR4 and DDR5 do
 * not, an ATX board needs an ATX-capable case) checked on the invented DEMO parts that ship with the source, so
 * they run without the CC BY-NC-SA hardware dataset.
 */
class DemoPartsCompatibilityTest {
    private static ProductCatalog demo;
    private final CompatibilityEngine engine = new CompatibilityEngine();

    @BeforeAll
    static void load() throws IOException {
        demo = ProductCatalog.parse(Files.readString(Path.of("../../data/demo/parts-catalog.json")));
    }

    private static Part part(String id) {
        Product p = demo.find(id).orElseThrow();
        Map<String, Object> m = new LinkedHashMap<>(p.specs());
        m.keySet().retainAll(List.of("socket", "chipset", "ramType", "maxRamGb", "capacityGb", "formFactor",
                "formFactors", "m2Slots", "sataPorts", "iface"));
        m.put("id", p.id());
        m.put("category", p.category().name());
        m.put("name", p.displayName());
        return Json.MAPPER.convertValue(m, Part.class);
    }

    private static Part cpu(String socket) {
        return Json.MAPPER.convertValue(Map.of("id", "x", "category", "CPU", "name", "cpu", "socket", socket,
                "series", "3000"), Part.class);
    }

    @Test
    void everyDemoPartIsLabelledDemo() {
        assertThat(demo.all()).isNotEmpty().allSatisfy(p -> {
            assertThat(p.displayName()).startsWith("DEMO");
            assertThat(p.specs()).containsEntry("demo", true);
        });
    }

    @Test
    void am4BuildWorks() {
        assertEquals(COMPATIBLE, engine.check(List.of(cpu("AM4"), part("demo-motherboard-am4-b550-atx"),
                part("demo-ram-ddr4-3200-16gb"), part("demo-case-atx-mid-tower"))).state());
    }

    @Test
    void wrongSocketMemoryAndCaseAreEachRejected() {
        assertEquals(INCOMPATIBLE, engine.check(List.of(cpu("AM5"), part("demo-motherboard-am4-b550-atx"))).state());
        assertEquals(INCOMPATIBLE, engine.check(List.of(part("demo-motherboard-am5-b650-matx"),
                part("demo-ram-ddr4-3600-32gb"))).state());
        assertEquals(INCOMPATIBLE, engine.check(List.of(part("demo-motherboard-am4-b550-atx"),
                part("demo-case-itx-small"))).state());
    }
}
