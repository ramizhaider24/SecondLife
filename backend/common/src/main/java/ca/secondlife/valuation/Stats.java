package ca.secondlife.valuation;

import java.util.Arrays;
import java.util.Comparator;
import java.util.stream.IntStream;

/** Small robust-statistics helpers. */
public final class Stats {
    private Stats() {
    }

    public static double median(double[] values) {
        double[] s = values.clone();
        Arrays.sort(s);
        int n = s.length;
        return n % 2 == 1 ? s[n / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
    }

    /** Weighted quantile using mid-point cumulative weights with linear interpolation. */
    public static double weightedQuantile(double[] values, double[] weights, double q) {
        int[] order = IntStream.range(0, values.length).boxed()
                .sorted(Comparator.comparingDouble(i -> values[i])).mapToInt(Integer::intValue).toArray();
        double total = Arrays.stream(weights).sum();
        double cumulative = 0;
        double previousPosition = 0;
        double previousValue = values[order[0]];
        for (int i : order) {
            double position = (cumulative + weights[i] / 2) / total;
            if (position >= q) {
                if (position == previousPosition || cumulative == 0) {
                    return values[i];
                }
                double t = (q - previousPosition) / (position - previousPosition);
                return previousValue + t * (values[i] - previousValue);
            }
            cumulative += weights[i];
            previousPosition = position;
            previousValue = values[i];
        }
        return previousValue;
    }

    /** Kish effective sample size. */
    public static double effectiveSize(double[] weights) {
        double sum = 0;
        double squares = 0;
        for (double w : weights) {
            sum += w;
            squares += w * w;
        }
        return squares == 0 ? 0 : sum * sum / squares;
    }

    /**
     * Indexes to keep after removing points whose modified z-score (MAD based, on log prices)
     * exceeds 3.5. With fewer than four points nothing is removed.
     */
    public static int[] inliers(double[] prices) {
        if (prices.length < 4) {
            return IntStream.range(0, prices.length).toArray();
        }
        double[] logs = Arrays.stream(prices).map(Math::log).toArray();
        double median = median(logs);
        double mad = median(Arrays.stream(logs).map(v -> Math.abs(v - median)).toArray());
        // A floor keeps near-identical prices from flagging ordinary differences.
        double scale = Math.max(mad, 0.05);
        return IntStream.range(0, prices.length)
                .filter(i -> 0.6745 * Math.abs(logs[i] - median) / scale <= 3.5).toArray();
    }

    public static double round2(double v) {
        return Math.round(v * 100) / 100.0;
    }

    public static double clamp(double v, double low, double high) {
        return Math.max(low, Math.min(high, v));
    }
}
