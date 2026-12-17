package ca.secondlife.compat;

import static ca.secondlife.compat.CompatibilityEngine.State.COMPATIBLE;
import static ca.secondlife.compat.CompatibilityEngine.State.INCOMPATIBLE;
import static ca.secondlife.compat.CompatibilityEngine.State.UNKNOWN;
import static org.assertj.core.api.Assertions.assertThat;

import ca.secondlife.compat.Part.Type;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class CompatibilityEngineTest {
    private final CompatibilityEngine engine = new CompatibilityEngine();

    private static Part cpu(String socket, Integer tdp) {
        return Part.of("c", Type.CPU, "cpu").with("socket", socket).with("tdpWatts", tdp).with("series", "5000").build();
    }

    private static Part board(String socket, String chipset) {
        return Part.of("b", Type.MOTHERBOARD, "board").with("socket", socket).with("chipset", chipset)
                .with("ramType", "DDR4").with("maxRamGb", 64).with("m2Slots", 1).with("sataPorts", 0)
                .with("formFactor", "ATX").build();
    }

    private CompatibilityEngine.State rule(List<Part> parts, String rule) {
        return engine.check(parts).findings().stream().filter(f -> f.rule().equals(rule)).findFirst()
                .map(CompatibilityEngine.Finding::state).orElse(null);
    }

    @Test
    void mismatchedSocketIsIncompatible() {
        assertThat(engine.check(List.of(cpu("AM5", 65), board("AM4", "B550"))).state()).isEqualTo(INCOMPATIBLE);
        assertThat(rule(List.of(cpu("AM4", 65), board("AM4", "B550")), "cpu-socket")).isEqualTo(COMPATIBLE);
    }

    @Test
    void missingInformationIsNeverCalledCompatible() {
        assertThat(engine.check(List.of(cpu(null, null), board("AM4", null))).state()).isEqualTo(UNKNOWN);
        assertThat(engine.check(List.of()).state()).isEqualTo(UNKNOWN);
        assertThat(engine.check(List.of(cpu("AM4", 65))).state()).isEqualTo(UNKNOWN);
    }

    @Test
    void chipsetMustBelongToTheSocketAndOlderBoardsMayNeedABiosUpdate() {
        assertThat(rule(List.of(cpu("AM4", 65), board("AM4", "B650")), "chipset")).isEqualTo(INCOMPATIBLE);
        assertThat(rule(List.of(cpu("AM4", 65), board("AM4", "B450")), "bios")).isEqualTo(UNKNOWN);
    }

    @ParameterizedTest
    @CsvSource({"300,INCOMPATIBLE", "450,UNKNOWN", "750,COMPATIBLE"})
    void powerSupplyNeedsHeadroom(int watts, CompatibilityEngine.State expected) {
        Part gpu = Part.of("g", Type.GPU, "gpu").with("tdpWatts", 220).build();
        Part psu = Part.of("p", Type.PSU, "psu").with("watts", watts).build();
        var result = engine.check(List.of(cpu("AM4", 65), gpu, psu));
        assertThat(result.estimatedLoadWatts()).isEqualTo(365);
        assertThat(result.recommendedPsuWatts()).isEqualTo(500);
        assertThat(rule(List.of(cpu("AM4", 65), gpu, psu), "power")).isEqualTo(expected);
    }

    @Test
    void memoryStorageAndCaseLimits() {
        Part ram = Part.of("r", Type.RAM, "ram").with("ramType", "DDR5").with("capacityGb", 128).build();
        Part sata = Part.of("s", Type.STORAGE, "ssd").with("iface", "SATA").build();
        Part gpu = Part.of("g", Type.GPU, "gpu").with("lengthMm", 340).build();
        Part pcCase = Part.of("k", Type.CASE, "case").with("maxGpuLengthMm", 320)
                .with("formFactors", List.of("mATX")).build();
        var parts = List.of(board("AM4", "B550"), ram, sata, gpu, pcCase);
        for (String failing : List.of("ram-type", "ram-capacity", "storage-interface", "gpu-length", "form-factor")) {
            assertThat(rule(parts, failing)).as(failing).isEqualTo(INCOMPATIBLE);
        }
    }
}
