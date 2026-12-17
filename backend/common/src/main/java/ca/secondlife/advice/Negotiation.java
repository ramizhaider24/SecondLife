package ca.secondlife.advice;

import ca.secondlife.catalog.Product;
import ca.secondlife.condition.CategoryRules;
import ca.secondlife.condition.Check;
import ca.secondlife.condition.CheckState;
import ca.secondlife.condition.Condition;
import ca.secondlife.valuation.Valuation;
import java.util.ArrayList;
import java.util.List;

/** Offer guidance built from templates and the valuation; no language model is involved. */
public record Negotiation(Long openingOfferCad, Long targetCad, Long maximumCad,
                          List<String> justification, List<String> messages, List<String> questions) {

    public static Negotiation of(Product product, CategoryRules rules, Condition condition,
                                 Valuation valuation, Double askingCad) {
        List<String> questions = new ArrayList<>();
        for (Check c : rules.checks()) {
            if (condition.finding(c.key()).state() != CheckState.OK) {
                questions.add(c.question());
            }
        }
        if (condition.warrantyMonths() == null) {
            questions.add("Is there any warranty left, and do you have the receipt?");
        }
        String name = product.displayName();
        if (valuation.status() != Valuation.Status.OK) {
            return new Negotiation(null, null, null, List.of("No price guidance: not enough comparable data."),
                    List.of("Hi, is the " + name + " still available? Before discussing price, could you tell me: "
                            + String.join(" ", questions.stream().limit(3).toList())), questions);
        }
        long maximum = round5(valuation.maxRecommendedCad());
        long target = Math.min(maximum, round5(valuation.fairValueCad() * 0.93));
        long opening = Math.min(target, round5(valuation.fairValueCad() * 0.85));
        if (askingCad != null) {
            long asking = Math.round(askingCad);
            maximum = Math.min(maximum, asking);
            target = Math.min(target, asking);
            opening = Math.min(opening, round5(askingCad * 0.95));
        }
        List<String> why = new ArrayList<>();
        why.add("Comparable items suggest about $" + Math.round(valuation.fairValueCad()) + " (range $"
                + Math.round(valuation.lowCad()) + " to $" + Math.round(valuation.highCad()) + "), from "
                + valuation.comparableCount() + " comparables.");
        valuation.adjustments().stream().filter(a -> a.amountCad() < 0)
                .forEach(a -> why.add(a.label() + " (about -$" + Math.round(-a.amountCad()) + ")."));
        List<String> messages = List.of(
                "Hi! I'm interested in the " + name + ". Would you take $" + opening + "? I can pick up and test it.",
                "Thanks for getting back to me. Similar ones are going for around $"
                        + Math.round(valuation.fairValueCad()) + " in this condition, so I could do $" + target
                        + " if everything checks out in person.",
                "I can do $" + maximum + " at most. If that works, when can we meet to test it?");
        return new Negotiation(opening, target, maximum, why, messages, questions);
    }

    private static long round5(double value) {
        return Math.max(0, (long) Math.floor(value / 5) * 5);
    }
}
