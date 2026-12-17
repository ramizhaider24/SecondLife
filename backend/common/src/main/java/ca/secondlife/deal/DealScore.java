package ca.secondlife.deal;

import java.util.List;

/** {@code score} is null when there is not enough evidence to judge the price. */
public record DealScore(Integer score, String verdict, boolean provisional, String version,
                        List<Component> components, List<String> caps) {
    public record Component(String key, String label, int weight, Integer points, String explanation) {
    }
}
