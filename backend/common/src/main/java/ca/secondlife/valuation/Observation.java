package ca.secondlife.valuation;

import ca.secondlife.condition.Grade;
import java.time.Instant;

/** A market price observation used as a comparable. */
public record Observation(String id, String productId, double priceCad, double originalPrice,
                          String currency, Grade grade, Kind kind, Dataset dataset, String region,
                          Instant observedAt, String source, String url, String fingerprint) {

    public enum Kind { SOLD, ASKING }

    /** DEMO observations are synthetic and never mixed with REAL ones. */
    public enum Dataset { REAL, DEMO }

    public Observation {
        if (!(priceCad > 0) || !Double.isFinite(priceCad)) {
            throw new IllegalArgumentException("price must be a positive number");
        }
        grade = grade == null ? Grade.UNKNOWN : grade;
        kind = kind == null ? Kind.ASKING : kind;
        dataset = dataset == null ? Dataset.REAL : dataset;
    }
}
