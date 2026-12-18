package ca.secondlife.app;

import ca.secondlife.condition.Grade;
import ca.secondlife.listing.ListingParser;
import ca.secondlife.listing.ParsedListing;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Turns text copied from a results page (or read from a screenshot) into one candidate per price.
 * Nothing is saved from here: the person reviews every row first.
 */
public final class ComparableText {
    public static final int MAX_ENTRIES = 200;

    private static final Pattern PRICE =
            Pattern.compile("(?i)(US ?\\$|C\\$|CA\\$|\\$) ?(\\d{1,3}(?:,\\d{3})+|\\d+)(\\.\\d{2})?");
    private static final Pattern NOISE = Pattern.compile(
            "(?i)^(\\+? ?(C\\$|US ?\\$|\\$)?[\\d.,]+ ?(shipping|km|mi)\\b.*|free shipping.*|sponsored|or best offer|buy it now|"
                    + "\\d+ bids?.*|top rated.*|watch|new listing|results?|save)$");
    private static final Pattern SOLD = Pattern.compile("(?i)\\bsold\\b(?! as)");

    public record Entry(String title, double price, String currency, Grade grade, String kind) {
    }

    private ComparableText() {
    }

    public static List<Entry> parse(String text) {
        List<String> lines = text.lines().map(String::strip)
                .filter(l -> !l.isEmpty() && !NOISE.matcher(l).matches()).toList();
        // Some sites print the price above the title, others below; the first of each tells which.
        boolean priceFirst = !lines.isEmpty() && title(lines.getFirst()).isEmpty()
                && PRICE.matcher(lines.getFirst()).find();
        List<Entry> out = new ArrayList<>();
        boolean[] used = new boolean[lines.size()];
        for (int i = 0; i < lines.size() && out.size() < MAX_ENTRIES; i++) {
            Matcher price = PRICE.matcher(lines.get(i));
            if (!price.find()) {
                continue;
            }
            String title = title(lines.get(i));
            String context = lines.get(i);
            int step = priceFirst ? 1 : -1;
            for (int j = i + step; title.isEmpty() && j >= 0 && j < lines.size() && Math.abs(j - i) <= 3; j += step) {
                if (PRICE.matcher(lines.get(j)).find()) {
                    break;
                }
                if (!used[j] && !title(lines.get(j)).isEmpty()) {
                    used[j] = true;
                    title = title(lines.get(j));
                    context += "\n" + lines.get(j);
                }
            }
            double value = Double.parseDouble(price.group(2).replace(",", "")
                    + (price.group(3) == null ? "" : price.group(3)));
            if (title.isEmpty() || value <= 0 || value > 1_000_000) {
                continue;
            }
            ParsedListing parsed = new ListingParser().parse(context);
            out.add(new Entry(title, value, price.group(1).toUpperCase().startsWith("US") ? "USD" : "CAD",
                    parsed.grade(), SOLD.matcher(context).find() ? "SOLD" : "ASKING"));
        }
        return out;
    }

    /** What is left of a line once prices and punctuation are removed, if it reads like a product name. */
    private static String title(String line) {
        String rest = PRICE.matcher(line).replaceAll(" ").replaceAll("(?i)\\bsold\\b|\\bobo\\b", " ")
                .replaceAll("\\s+", " ").replaceAll("^[\\s\\-–|:•·,]+|[\\s\\-–|:•·,]+$", "");
        // A location such as "Ottawa, ON" is not a title.
        if (rest.length() < 6 || !rest.contains(" ") || rest.matches("[A-Za-z .'-]+, ?[A-Z]{2}")) {
            return "";
        }
        return rest.length() > 200 ? rest.substring(0, 200) : rest;
    }
}
