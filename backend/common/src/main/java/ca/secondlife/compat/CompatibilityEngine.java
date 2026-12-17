package ca.secondlife.compat;

import ca.secondlife.compat.Part.Type;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/** Rule-based checks with three outcomes. Missing information is UNKNOWN, never assumed fine. */
public final class CompatibilityEngine {
    public enum State { COMPATIBLE, INCOMPATIBLE, UNKNOWN }

    public record Finding(String rule, State state, String explanation) {
    }

    public record Result(State state, List<Finding> findings, Integer estimatedLoadWatts,
                         Integer recommendedPsuWatts) {
    }

    /** Chipset and CPU series pairs that work only after a BIOS update on older board stock. */
    private static final Map<String, List<String>> BIOS_SENSITIVE = Map.of(
            "5000", List.of("A320", "B350", "X370", "B450", "X470", "A520", "B550", "X570"),
            "3000", List.of("A320", "B350", "X370", "B450", "X470"),
            "8000", List.of("A620", "B650", "X670"),
            "9000", List.of("A620", "B650", "X670"),
            "13", List.of("H610", "B660", "H670", "Z690"),
            "14", List.of("H610", "B660", "H670", "Z690", "B760", "Z790"));

    private static final Map<String, String> CHIPSET_SOCKET = Map.ofEntries(
            Map.entry("A320", "AM4"), Map.entry("B350", "AM4"), Map.entry("X370", "AM4"), Map.entry("B450", "AM4"),
            Map.entry("X470", "AM4"), Map.entry("A520", "AM4"), Map.entry("B550", "AM4"), Map.entry("X570", "AM4"),
            Map.entry("A620", "AM5"), Map.entry("B650", "AM5"), Map.entry("X670", "AM5"), Map.entry("B850", "AM5"),
            Map.entry("X870", "AM5"), Map.entry("H610", "LGA1700"), Map.entry("B660", "LGA1700"),
            Map.entry("H670", "LGA1700"), Map.entry("Z690", "LGA1700"), Map.entry("B760", "LGA1700"),
            Map.entry("Z790", "LGA1700"), Map.entry("B860", "LGA1851"), Map.entry("Z890", "LGA1851"),
            Map.entry("B560", "LGA1200"), Map.entry("Z590", "LGA1200"), Map.entry("B460", "LGA1200"));

    private static final int BASE_SYSTEM_WATTS = 80;
    private static final double PSU_HEADROOM = 1.3;

    public Result check(List<Part> parts) {
        Part cpu = first(parts, Type.CPU);
        Part gpu = first(parts, Type.GPU);
        Part board = first(parts, Type.MOTHERBOARD);
        Part ram = first(parts, Type.RAM);
        Part storage = first(parts, Type.STORAGE);
        Part psu = first(parts, Type.PSU);
        Part pcCase = first(parts, Type.CASE);
        List<Finding> out = new ArrayList<>();

        if (cpu != null && board != null) {
            out.add(match("cpu-socket", cpu.socket(), board.socket(),
                    "CPU socket " + cpu.socket() + " vs motherboard socket " + board.socket()));
            if (board.chipset() != null && board.socket() != null) {
                String expected = CHIPSET_SOCKET.get(board.chipset().toUpperCase());
                if (expected == null) {
                    out.add(new Finding("chipset", State.UNKNOWN, "Chipset " + board.chipset() + " is not in the rules."));
                } else if (!expected.equals(board.socket())) {
                    out.add(new Finding("chipset", State.INCOMPATIBLE,
                            board.chipset() + " boards use " + expected + ", not " + board.socket() + "."));
                }
            }
            if (board.chipset() == null || cpu.series() == null) {
                out.add(new Finding("bios", State.UNKNOWN, "BIOS support cannot be judged without chipset and CPU series."));
            } else if (BIOS_SENSITIVE.getOrDefault(cpu.series(), List.of()).contains(board.chipset().toUpperCase())) {
                out.add(new Finding("bios", State.UNKNOWN, "A " + board.chipset() + " board may need a BIOS update "
                        + "for this CPU. Check the maker's CPU support list."));
            }
        }
        if (ram != null && board != null) {
            out.add(match("ram-type", ram.ramType(), board.ramType(),
                    ram.ramType() + " memory vs " + board.ramType() + " motherboard"));
            out.add(atMost("ram-capacity", ram.capacityGb(), board.maxRamGb(),
                    ram.capacityGb() + " GB against a board maximum of " + board.maxRamGb() + " GB"));
        }
        if (storage != null && board != null) {
            boolean nvme = "NVME".equalsIgnoreCase(storage.iface());
            Integer slots = nvme ? board.m2Slots() : board.sataPorts();
            State state = storage.iface() == null || slots == null ? State.UNKNOWN
                    : slots > 0 ? State.COMPATIBLE : State.INCOMPATIBLE;
            out.add(new Finding("storage-interface", state,
                    (nvme ? "NVMe drive needs an M.2 slot" : "Drive needs a free SATA port")));
        }
        Integer load = null;
        Integer recommended = null;
        if (cpu != null || gpu != null) {
            boolean knowable = (cpu == null || cpu.tdpWatts() != null) && (gpu == null || gpu.tdpWatts() != null);
            if (knowable) {
                load = BASE_SYSTEM_WATTS + value(cpu == null ? null : cpu.tdpWatts())
                        + value(gpu == null ? null : gpu.tdpWatts());
                recommended = (int) (Math.ceil(load * PSU_HEADROOM / 50) * 50);
            }
            if (psu != null) {
                State state;
                String why;
                if (load == null || psu.watts() == null) {
                    state = State.UNKNOWN;
                    why = "Power draw or supply rating is unknown.";
                } else if (psu.watts() < load) {
                    state = State.INCOMPATIBLE;
                    why = psu.watts() + " W is below the estimated load of " + load + " W.";
                } else if (psu.watts() < recommended) {
                    state = State.UNKNOWN;
                    why = psu.watts() + " W leaves little headroom; " + recommended + " W is recommended.";
                } else {
                    state = State.COMPATIBLE;
                    why = psu.watts() + " W covers an estimated " + load + " W load with headroom.";
                }
                out.add(new Finding("power", state, why));
            }
        }
        if (gpu != null && pcCase != null) {
            out.add(atMost("gpu-length", gpu.lengthMm(), pcCase.maxGpuLengthMm(),
                    "Card length " + text(gpu.lengthMm()) + " mm vs case limit " + text(pcCase.maxGpuLengthMm()) + " mm"));
        }
        if (board != null && pcCase != null) {
            State state = board.formFactor() == null || pcCase.formFactors() == null ? State.UNKNOWN
                    : pcCase.formFactors().stream().anyMatch(board.formFactor()::equalsIgnoreCase)
                    ? State.COMPATIBLE : State.INCOMPATIBLE;
            out.add(new Finding("form-factor", state, "Motherboard form factor " + board.formFactor() + " in this case"));
        }
        Part cooler = first(parts, Type.COOLER);
        if (cooler != null && cpu != null) {
            State state = cooler.sockets() == null || cpu.socket() == null ? State.UNKNOWN
                    : cooler.sockets().stream().anyMatch(cpu.socket()::equalsIgnoreCase)
                    ? State.COMPATIBLE : State.INCOMPATIBLE;
            out.add(new Finding("cooler-socket", state, "Cooler mounting support for socket " + cpu.socket()));
        }
        if (cooler != null && pcCase != null) {
            out.add(atMost("cooler-height", cooler.heightMm(), pcCase.maxCoolerHeightMm(), "Cooler height "
                    + text(cooler.heightMm()) + " mm vs case limit " + text(pcCase.maxCoolerHeightMm()) + " mm"));
        }
        State overall = out.stream().anyMatch(f -> f.state() == State.INCOMPATIBLE) ? State.INCOMPATIBLE
                : out.isEmpty() || out.stream().anyMatch(f -> f.state() == State.UNKNOWN) ? State.UNKNOWN
                : State.COMPATIBLE;
        return new Result(overall, out, load, recommended);
    }

    private static Finding match(String rule, String a, String b, String why) {
        State state = a == null || b == null ? State.UNKNOWN
                : a.equalsIgnoreCase(b) ? State.COMPATIBLE : State.INCOMPATIBLE;
        return new Finding(rule, state, why);
    }

    private static Finding atMost(String rule, Integer value, Integer limit, String why) {
        State state = value == null || limit == null ? State.UNKNOWN
                : value <= limit ? State.COMPATIBLE : State.INCOMPATIBLE;
        return new Finding(rule, state, why);
    }

    private static Part first(List<Part> parts, Type type) {
        return parts.stream().filter(Objects::nonNull).filter(p -> p.category() == type).findFirst().orElse(null);
    }

    private static int value(Integer i) {
        return i == null ? 0 : i;
    }

    private static String text(Integer i) {
        return i == null ? "unknown" : i.toString();
    }
}
