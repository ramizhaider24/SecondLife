package ca.secondlife.valuation;

import java.util.List;

public record Valuation(Status status, Double fairValueCad, Double lowCad, Double highCad,
                        Double maxRecommendedCad, Double marketBaselineCad, Double differenceCad,
                        double confidence, Level confidenceLevel, int comparableCount,
                        int outliersExcluded, String method, List<Adjustment> adjustments,
                        List<String> notes, Evidence evidence) {

    /** What the estimate rests on, so a buyer can judge it. */
    public record Evidence(int sold, int asking, int auction, String oldest, String newest, boolean historical) {
    }

    /** Without an evidence summary, for callers that only need the figures. */
    public Valuation(Status status, Double fairValueCad, Double lowCad, Double highCad, Double maxRecommendedCad,
                     Double marketBaselineCad, Double differenceCad, double confidence, Level confidenceLevel,
                     int comparableCount, int outliersExcluded, String method, List<Adjustment> adjustments,
                     List<String> notes) {
        this(status, fairValueCad, lowCad, highCad, maxRecommendedCad, marketBaselineCad, differenceCad, confidence,
                confidenceLevel, comparableCount, outliersExcluded, method, adjustments, notes, null);
    }

    public enum Status { OK, INSUFFICIENT_DATA }

    public enum Level { NONE, LOW, MEDIUM, HIGH }

    public static Valuation insufficient(int comparables, String method, List<String> notes) {
        return new Valuation(Status.INSUFFICIENT_DATA, null, null, null, null, null, null, 0,
                Level.NONE, comparables, 0, method, List.of(), notes, null);
    }
}
