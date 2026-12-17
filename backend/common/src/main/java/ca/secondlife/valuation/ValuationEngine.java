package ca.secondlife.valuation;

import static ca.secondlife.valuation.Stats.clamp;
import static ca.secondlife.valuation.Stats.round2;

import ca.secondlife.condition.CategoryRules;
import ca.secondlife.condition.Check;
import ca.secondlife.condition.CheckState;
import ca.secondlife.condition.Condition;
import ca.secondlife.condition.Finding;
import ca.secondlife.condition.Grade;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Comparable-sales valuation.
 *
 * <p>Each comparable is normalised to GOOD condition, outliers are removed, and a weighted median
 * gives the market baseline. The target item's condition is then applied once. Product age is not
 * applied separately because current comparables already reflect it.
 */
public final class ValuationEngine {
    public static final String METHOD = "comparables-weighted-median-v2";
    public static final int MIN_COMPARABLES = 3;
    static final Duration MAX_AGE = Duration.ofDays(365);
    /** Used only when there is not enough recent evidence; prices are then aged and confidence capped. */
    static final Duration MAX_HISTORICAL_AGE = Duration.ofDays(1095);
    static final double HALF_LIFE_DAYS = 60;

    private static List<Observation> distinct(List<Observation> observations, Instant asOf, Duration maxAge) {
        Map<String, Observation> unique = new LinkedHashMap<>();
        // A canonical order makes ties and floating-point sums independent of how rows were stored.
        for (Observation o : observations.stream().sorted(Comparator.comparingDouble(Observation::priceCad)
                .thenComparing(Observation::observedAt).thenComparing(Observation::grade)
                .thenComparing(Observation::kind).thenComparing(Observation::id)).toList()) {
            Duration age = Duration.between(o.observedAt(), asOf);
            if (age.compareTo(maxAge) <= 0 && !age.isNegative() && o.grade() != Grade.FOR_PARTS) {
                unique.putIfAbsent(o.fingerprint() == null ? o.id() : o.fingerprint(), o);
            }
        }
        return new ArrayList<>(unique.values());
    }

    public Valuation value(CategoryRules rules, Condition condition, List<Observation> observations,
                           String region, Double askingCad, Instant asOf) {
        List<Observation> usable = distinct(observations, asOf, MAX_AGE);
        boolean historical = false;
        if (usable.size() < MIN_COMPARABLES) {
            List<Observation> older = distinct(observations, asOf, MAX_HISTORICAL_AGE);
            // A stale price or two never rescues an estimate: the older history must itself be substantial.
            if (older.size() - usable.size() >= MIN_COMPARABLES) {
                usable = older;
                historical = true;
            }
        }
        List<String> notes = new ArrayList<>();
        if (usable.size() < MIN_COMPARABLES) {
            notes.add("Need at least " + MIN_COMPARABLES + " distinct comparable prices from the last "
                    + "12 months; found " + usable.size() + ". Add comparables to get a valuation.");
            return Valuation.insufficient(usable.size(), METHOD, notes);
        }
        boolean aged = historical;
        double[] normalised = usable.stream().mapToDouble(o -> {
            double price = o.priceCad() / o.grade().factor();
            // Old prices are moved to today with the category's assumed depreciation.
            return aged ? price * Math.pow(1 - rules.monthlyDepreciation(),
                    Duration.between(o.observedAt(), asOf).toDays() / 30.44) : price;
        }).toArray();
        int[] keep = Stats.inliers(normalised);
        int excluded = usable.size() - keep.length;
        if (keep.length < MIN_COMPARABLES) {
            notes.add("Comparable prices disagree too much to estimate a value.");
            return Valuation.insufficient(keep.length, METHOD, notes);
        }
        double[] prices = new double[keep.length];
        double[] weights = new double[keep.length];
        double recencySum = 0;
        int asking = 0;
        for (int i = 0; i < keep.length; i++) {
            Observation o = usable.get(keep[i]);
            double ageDays = Duration.between(o.observedAt(), asOf).toHours() / 24.0;
            double recency = Math.pow(2, -ageDays / HALF_LIFE_DAYS);
            double weight = recency;
            if (o.kind() == Observation.Kind.ASKING) {
                weight *= 0.7;
                asking++;
            }
            if (region != null && o.region() != null && !region.equalsIgnoreCase(o.region())) {
                weight *= 0.85;
            }
            if (o.grade() == Grade.UNKNOWN) {
                weight *= 0.7;
            }
            prices[i] = normalised[keep[i]];
            weights[i] = weight;
            recencySum += recency;
        }
        double baseline = Stats.weightedQuantile(prices, weights, 0.5);
        double q25 = Stats.weightedQuantile(prices, weights, 0.25);
        double q75 = Stats.weightedQuantile(prices, weights, 0.75);
        double effective = Stats.effectiveSize(weights);
        double minHalfWidth = baseline * Math.max(0.05, 0.2 / Math.sqrt(effective));
        double low = Math.min(q25, baseline - minHalfWidth);
        double high = Math.max(q75, baseline + minHalfWidth);

        List<Adjustment> adjustments = new ArrayList<>();
        double value = baseline;
        double multiplier = 1;
        Grade grade = condition.grade();
        if (grade.factor() != 1) {
            value = multiply(adjustments, value, grade.factor(), "GRADE", "Overall condition: " + grade,
                    "Graded condition relative to GOOD.");
            multiplier *= grade.factor();
        }
        double repairs = 0;
        int criticalUnknown = 0;
        int known = 0;
        for (Check check : rules.checks()) {
            Finding finding = condition.finding(check.key());
            if (finding.state() == CheckState.UNKNOWN) {
                if (check.critical()) {
                    criticalUnknown++;
                }
                continue;
            }
            known++;
            if (finding.state() != CheckState.FAULT || grade == Grade.FOR_PARTS) {
                continue; // a FOR_PARTS grade already prices functional faults
            }
            if (check.cosmetic() && (grade == Grade.FAIR || grade == Grade.POOR)) {
                notes.add("'" + check.label() + "' is already reflected in the " + grade + " grade.");
                continue;
            }
            Double override = finding.repairCostCad();
            if (check.repairCostCad() != null || override != null) {
                double cost = override != null ? override : check.repairCostCad();
                repairs += cost;
                adjustments.add(new Adjustment("REPAIR_" + check.key(), "Repair: " + check.label(),
                        -round2(cost), override != null ? "Your repair estimate." : "Assumed repair cost estimate."));
            } else {
                value = multiply(adjustments, value, check.faultFactor(), "FAULT_" + check.key(),
                        "Fault: " + check.label(), "Heuristic reduction for this fault.");
                multiplier *= check.faultFactor();
            }
        }
        Integer warranty = condition.warrantyMonths();
        if (warranty != null && warranty > 0 && grade != Grade.FOR_PARTS) {
            double factor = 1 + Math.min(0.08, warranty * 0.003);
            value = multiply(adjustments, value, factor, "WARRANTY", warranty + " months warranty remaining",
                    "Premium of 0.3% per month, capped at 8%. Verify with the manufacturer.");
            multiplier *= factor;
        }
        if (condition.accessories().stream().anyMatch(a -> a.toLowerCase().contains("box"))) {
            value = multiply(adjustments, value, 1.02, "BOX", "Original box included", "Small resale premium.");
            multiplier *= 1.02;
        }
        if (condition.batteryHealthPct() != null && condition.batteryHealthPct() < 90
                && condition.finding("battery").state() != CheckState.FAULT) {
            double factor = 1 - Math.min(0.25, (90 - condition.batteryHealthPct()) * 0.005);
            value = multiply(adjustments, value, factor, "BATTERY",
                    "Battery health " + condition.batteryHealthPct() + "%", "0.5% per point below 90%.");
            multiplier *= factor;
        }
        value = Math.max(0, value - repairs);
        low = Math.max(0, low * multiplier - repairs);
        high = Math.max(0, high * multiplier - repairs);

        int checks = rules.checks().size();
        double completeness = 0.5 * (checks == 0 ? 1 : (double) known / checks)
                + 0.5 * (grade == Grade.UNKNOWN ? 0 : 1);
        double spread = clamp(1 - 2 * (q75 - q25) / baseline, 0, 1);
        double confidence = 0.4 * Math.min(1, effective / 10) + 0.25 * spread
                + 0.2 * (recencySum / keep.length) + 0.15 * completeness;
        if (keep.length < 5) {
            confidence = Math.min(confidence, 0.55);
        }
        if (grade == Grade.UNKNOWN) {
            // An unstated condition is not treated as verified good: the range reaches down to FAIR.
            confidence = Math.min(confidence, 0.55);
            low *= Grade.FAIR.factor();
            notes.add("Overall condition is unknown, so the range extends down to a FAIR item.");
        }
        if (historical) {
            confidence = Math.min(confidence, 0.35);
        }
        confidence = round2(clamp(confidence, 0, 1));
        Valuation.Level level = confidence >= 0.7 ? Valuation.Level.HIGH
                : confidence >= 0.45 ? Valuation.Level.MEDIUM : Valuation.Level.LOW;
        double margin = Math.min(0.25, 0.02 + 0.12 * (1 - confidence) + 0.02 * criticalUnknown);

        notes.add("Market baseline from " + keep.length + " comparables, normalised to GOOD condition.");
        if (excluded > 0) {
            notes.add(excluded + " outlier price(s) excluded (median absolute deviation test).");
        }
        if (asking * 2 > keep.length) {
            notes.add("Most comparables are asking prices, which tend to exceed actual sale prices.");
        }
        if (criticalUnknown > 0) {
            notes.add(criticalUnknown + " critical check(s) are unverified, lowering the recommended maximum.");
        }
        int auction = 0;
        Instant oldest = null;
        Instant newest = null;
        for (int i : keep) {
            Observation o = usable.get(i);
            auction += o.source() != null && o.source().startsWith("GCSurplus") ? 1 : 0;
            oldest = oldest == null || o.observedAt().isBefore(oldest) ? o.observedAt() : oldest;
            newest = newest == null || o.observedAt().isAfter(newest) ? o.observedAt() : newest;
        }
        var evidence = new Valuation.Evidence(keep.length - asking, asking, auction,
                oldest.toString().substring(0, 10), newest.toString().substring(0, 10), historical);
        if (historical) {
            notes.add("HISTORICAL ESTIMATE: fewer than " + MIN_COMPARABLES + " comparables from the last 12 months. "
                    + "Prices as old as " + evidence.oldest() + " are included and aged by an assumed "
                    + Math.round(rules.monthlyDepreciation() * 1000) / 10.0 + "% a month. Add current listings.");
        }
        if (auction > 0) {
            notes.add(auction + " comparable(s) are government surplus auctions, sold as-is without warranty; "
                    + "they can differ from private-sale prices.");
        }
        Double difference = askingCad == null ? null : round2(askingCad - value);
        return new Valuation(Valuation.Status.OK, round2(value), round2(low), round2(high),
                round2(value * (1 - margin)), round2(baseline), difference, confidence, level,
                keep.length, excluded, METHOD, List.copyOf(adjustments), List.copyOf(notes), evidence);
    }

    private static double multiply(List<Adjustment> out, double value, double factor, String code,
                                   String label, String explanation) {
        double next = value * factor;
        out.add(new Adjustment(code, label, round2(next - value), explanation));
        return next;
    }
}
