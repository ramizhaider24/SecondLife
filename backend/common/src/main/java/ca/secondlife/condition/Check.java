package ca.secondlife.condition;

/**
 * One inspectable property. A fault is priced by exactly one of {@code faultFactor} (multiplier)
 * or {@code repairCostCad} (deduction).
 */
public record Check(String key, String label, boolean critical, boolean cosmetic, Double faultFactor,
                    Double repairCostCad, String howToCheck, String question) {
    public Check {
        if ((faultFactor == null) == (repairCostCad == null)) {
            throw new IllegalArgumentException(key + ": exactly one of faultFactor / repairCostCad required");
        }
    }
}
