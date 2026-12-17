package ca.secondlife.valuation;

import java.util.List;

public record Valuation(Status status, Double fairValueCad, Double lowCad, Double highCad,
                        Double maxRecommendedCad, Double marketBaselineCad, Double differenceCad,
                        double confidence, Level confidenceLevel, int comparableCount,
                        int outliersExcluded, String method, List<Adjustment> adjustments,
                        List<String> notes) {

    public enum Status { OK, INSUFFICIENT_DATA }

    public enum Level { NONE, LOW, MEDIUM, HIGH }

    public static Valuation insufficient(int comparables, String method, List<String> notes) {
        return new Valuation(Status.INSUFFICIENT_DATA, null, null, null, null, null, null, 0,
                Level.NONE, comparables, 0, method, List.of(), notes);
    }
}
