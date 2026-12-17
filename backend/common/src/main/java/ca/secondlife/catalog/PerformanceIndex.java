package ca.secondlife.catalog;

import java.util.OptionalDouble;

/**
 * Theoretical throughput indexes derived from published specifications. These are NOT benchmarks:
 * they ignore architecture and driver differences and are only a rough guide across vendors.
 */
public final class PerformanceIndex {
    public static final String METHOD = "spec-theoretical-v1";

    public enum Workload { GAMING, PRODUCTIVITY, COMPUTE, MACHINE_LEARNING }

    private PerformanceIndex() {
    }

    public static OptionalDouble of(Product p, Workload workload) {
        return switch (p.category()) {
            case GPU -> gpu(p, workload);
            case CPU -> cpu(p, workload);
            default -> OptionalDouble.empty();
        };
    }

    /** Geometric mean relative to a 12 TFLOPS / 360 GB/s / 360 GTexel reference = 100. */
    private static OptionalDouble gpu(Product p, Workload workload) {
        Double fp32 = p.spec("fp32Tflops");
        Double bandwidth = p.spec("bandwidthGbps");
        Double texture = p.spec("textureRateGtexs");
        Double vram = p.spec("vramGb");
        if (fp32 == null || bandwidth == null || vram == null) {
            return OptionalDouble.empty();
        }
        double f = fp32 / 12.0;
        double b = bandwidth / 360.0;
        double t = texture == null ? f : texture / 360.0;
        double v = vram / 12.0;
        double score = switch (workload) {
            case GAMING -> Math.pow(f, 0.4) * Math.pow(b, 0.3) * Math.pow(t, 0.3);
            case PRODUCTIVITY -> Math.pow(f, 0.6) * Math.pow(b, 0.2) * Math.pow(v, 0.2);
            case COMPUTE -> f;
            case MACHINE_LEARNING -> Math.pow(v, 0.45) * Math.pow(b, 0.35) * Math.pow(f, 0.2);
        };
        return OptionalDouble.of(Math.round(score * 1000) / 10.0);
    }

    /** Clock x cores relative to a 6-core 4.4 GHz reference = 100. */
    private static OptionalDouble cpu(Product p, Workload workload) {
        Double cores = p.spec("cores");
        Double clock = p.spec("boostClockGhz") != null ? p.spec("boostClockGhz") : p.spec("baseClockGhz");
        if (cores == null || clock == null) {
            return OptionalDouble.empty();
        }
        double single = clock / 4.4;
        double multi = Math.pow(cores / 6.0, 0.8) * single;
        double cache = p.spec("l3CacheMb") == null ? 1 : Math.pow(p.spec("l3CacheMb") / 32.0, 0.15);
        double score = switch (workload) {
            case GAMING -> single * cache * Math.pow(Math.min(cores, 8) / 6.0, 0.25);
            case PRODUCTIVITY, COMPUTE, MACHINE_LEARNING -> multi;
        };
        return OptionalDouble.of(Math.round(score * 1000) / 10.0);
    }
}
