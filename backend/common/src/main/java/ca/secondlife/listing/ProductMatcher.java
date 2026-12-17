package ca.secondlife.listing;

import ca.secondlife.catalog.Category;
import ca.secondlife.catalog.Product;
import ca.secondlife.catalog.ProductCatalog;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Matches free text to catalog products. The model number and its suffix (Ti, SUPER, XT, X3D...)
 * must match exactly; fuzziness is only tolerated in family words such as "GeForce" or "Ryzen".
 */
public final class ProductMatcher {
    public record Match(String productId, String name, double confidence, List<String> reasons) {
    }

    private static final Pattern VRAM = Pattern.compile("\\b(\\d{1,2})\\s?(?:gb|g)\\b");
    private static final Set<String> GPU_SUFFIXES = Set.of("ti", "super", "xt", "xtx", "gre");
    private static final List<String> FAMILY_WORDS =
            List.of("geforce", "radeon", "ryzen", "core", "arc", "rtx", "gtx", "rx", "ultra");

    private static final Pattern NON_ALNUM = Pattern.compile("[^a-z0-9]+");
    private static final Pattern GLUED_PREFIX = Pattern.compile("\\b(rtx|gtx|rx)(\\d)");
    private static final Pattern GLUED_SUFFIX = Pattern.compile("\\b(\\d{4})(ti|super|xtx|xt|gre)\\b");
    private static final Pattern SPACED_CORE = Pattern.compile("\\bi ([3579]) (\\d{4,5})");
    private static final Pattern GLUED_TI_SUPER = Pattern.compile("\\btisuper\\b");
    private static final Pattern SPACES = Pattern.compile("\\s+");
    /** Normalised catalog model names. The catalog is small and fixed, so this stays bounded. */
    private static final Map<String, String> MODELS = new ConcurrentHashMap<>();

    private static String model(Product p) {
        return MODELS.computeIfAbsent(p.model(), ProductMatcher::normalise);
    }

    private static final Map<ProductCatalog, SkuIndex> INDEXES = new ConcurrentHashMap<>();

    private final ProductCatalog catalog;

    public ProductMatcher(ProductCatalog catalog) {
        this.catalog = catalog;
    }

    public static String normalise(String text) {
        String t = text.toLowerCase(Locale.ROOT).replace("+", " plus ").replace("ps5", "playstation 5")
                .replace("ps4", "playstation 4");
        t = NON_ALNUM.matcher(t).replaceAll(" ");
        t = GLUED_PREFIX.matcher(t).replaceAll("$1 $2");
        t = GLUED_SUFFIX.matcher(t).replaceAll("$1 $2");
        t = SPACED_CORE.matcher(t).replaceAll("i$1 $2");
        t = GLUED_TI_SUPER.matcher(t).replaceAll("ti super");
        return " " + SPACES.matcher(t.trim()).replaceAll(" ") + " ";
    }

    public static Set<Integer> memorySizes(String text) {
        Matcher m = VRAM.matcher(normalise(text));
        Set<Integer> sizes = new java.util.LinkedHashSet<>();
        while (m.find()) {
            sizes.add(Integer.parseInt(m.group(1)));
        }
        return sizes;
    }

    public List<Match> match(String text, Category category) {
        String haystack = normalise(text);
        Set<Integer> sizes = memorySizes(text);
        List<Match> out = new ArrayList<>();
        for (Category c : List.of(Category.GPU, Category.CPU)) {
            if (category != null && c != category) {
                continue;
            }
            for (Product p : catalog.byCategory(c)) {
                Match m = c == Category.GPU ? gpu(p, haystack, sizes) : cpu(p, haystack);
                if (m != null) {
                    out.add(m);
                }
            }
        }
        out.addAll(INDEXES.computeIfAbsent(catalog, SkuIndex::new).match(text, haystack, category));
        // A whole device outranks its components: a laptop listing also names its processor.
        out.sort(Comparator.comparing((Match m) -> !(m.confidence() >= 0.75 && isWholeDevice(m.productId())))
                .thenComparing(Comparator.comparingDouble(Match::confidence).reversed())
                .thenComparing(Match::productId));
        return out.size() > 5 ? List.copyOf(out.subList(0, 5)) : List.copyOf(out);
    }

    private boolean isWholeDevice(String productId) {
        return SkuIndex.DEVICES.contains(catalog.require(productId).category());
    }

    private Match gpu(Product p, String haystack, Set<Integer> sizes) {
        String[] tokens = model(p).trim().split(" ");
        int numberAt = -1;
        for (int i = 0; i < tokens.length; i++) {
            if (tokens[i].matches("[ab]?\\d{3,4}")) {
                numberAt = i;
            }
        }
        if (numberAt < 0) {
            return null;
        }
        String number = tokens[numberAt];
        String suffix = String.join(" ", java.util.Arrays.copyOfRange(tokens, numberAt + 1, tokens.length));
        String[] words = haystack.trim().split(" ");
        boolean found = false;
        for (int i = 0; i < words.length && !found; i++) {
            if (!words[i].equals(number)) {
                continue;
            }
            StringBuilder following = new StringBuilder();
            for (int j = i + 1; j < words.length && GPU_SUFFIXES.contains(words[j]); j++) {
                following.append(following.isEmpty() ? "" : " ").append(words[j]);
            }
            found = following.toString().equals(suffix);
        }
        // Short numbers are ambiguous without a family word ("16 gb for 580 dollars").
        if (!found || (number.length() == 3 && !haystack.contains(" arc "))) {
            return null;
        }
        List<String> reasons = new ArrayList<>(List.of("model " + p.model()));
        double confidence = 0.65;
        if (hasFamilyWord(p, haystack)) {
            confidence += 0.15;
            reasons.add("family name present");
        }
        int vram = p.spec("vramGb").intValue();
        long variants = catalog.byCategory(Category.GPU).stream().filter(o -> o.model().equals(p.model())).count();
        if (sizes.contains(vram)) {
            confidence += 0.2;
            reasons.add(vram + " GB memory matches");
        } else if (!sizes.isEmpty()) {
            confidence -= 0.25;
            reasons.add("listing states a different memory size");
        } else if (variants > 1) {
            confidence -= 0.2;
            reasons.add("several memory sizes exist; none stated");
        } else {
            confidence += 0.1;
        }
        return new Match(p.id(), p.displayName(), round(confidence), reasons);
    }

    private Match cpu(Product p, String haystack) {
        String model = model(p).trim();
        String[] tokens = model.split(" ");
        String number = tokens[tokens.length - 1];
        if (!haystack.contains(" " + number + " ")) {
            return null;
        }
        String tier = tokens[tokens.length - 2];
        boolean tierPresent = haystack.contains(" " + tier + " " + number + " ");
        boolean intel = "Intel".equals(p.brand());
        // "7 265k" style numbers need their tier; 4-5 digit numbers alone need a family word.
        if (number.length() <= 4 && number.matches("\\d{3}[a-z]{0,2}") && !tierPresent) {
            return null;
        }
        boolean family = hasFamilyWord(p, haystack) || tierPresent || (intel && haystack.contains(" intel "));
        if (!family && number.matches("\\d+")) {
            return null;
        }
        double confidence = 0.65 + (family ? 0.15 : 0) + (tierPresent ? 0.2 : 0.05);
        return new Match(p.id(), p.displayName(), round(confidence), List.of("model " + p.model()));
    }

    private static boolean hasFamilyWord(Product p, String haystack) {
        String model = model(p);
        return FAMILY_WORDS.stream().anyMatch(w -> model.contains(" " + w + " ") && haystack.contains(" " + w + " "));
    }

    private static double round(double v) {
        return Math.round(Math.max(0, Math.min(1, v)) * 100) / 100.0;
    }
}
