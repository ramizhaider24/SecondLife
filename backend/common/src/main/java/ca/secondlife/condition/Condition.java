package ca.secondlife.condition;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Condition of one item. Findings are keyed by check id, so a fault can only be counted once.
 */
public record Condition(Grade grade, Provenance gradeProvenance, Map<String, Finding> findings,
                        Integer warrantyMonths, List<String> accessories, Integer batteryHealthPct) {

    public Condition {
        grade = grade == null ? Grade.UNKNOWN : grade;
        gradeProvenance = gradeProvenance == null ? Provenance.UNKNOWN : gradeProvenance;
        findings = findings == null ? Map.of() : new LinkedHashMap<>(findings);
        accessories = accessories == null ? List.of() : List.copyOf(accessories);
        if (warrantyMonths != null && warrantyMonths < 0) {
            throw new IllegalArgumentException("warrantyMonths cannot be negative");
        }
        if (batteryHealthPct != null && (batteryHealthPct < 0 || batteryHealthPct > 100)) {
            throw new IllegalArgumentException("batteryHealthPct must be 0-100");
        }
    }

    public static Condition of(Grade grade) {
        return new Condition(grade, Provenance.SELLER_REPORTED, Map.of(), null, List.of(), null);
    }

    public Finding finding(String key) {
        return findings.getOrDefault(key, Finding.unknown());
    }
}
