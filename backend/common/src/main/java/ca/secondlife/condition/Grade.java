package ca.secondlife.condition;

/** Overall condition grade with its price factor relative to GOOD (documented heuristic, v1). */
public enum Grade {
    NEW_SEALED(1.20), LIKE_NEW(1.08), GOOD(1.0), FAIR(0.88), POOR(0.72), FOR_PARTS(0.35), UNKNOWN(1.0);

    private final double factor;

    Grade(double factor) {
        this.factor = factor;
    }

    public double factor() {
        return factor;
    }
}
