package ca.secondlife.listing;

import ca.secondlife.catalog.Category;
import ca.secondlife.catalog.Product;
import ca.secondlife.catalog.ProductCatalog;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Matching for everything that is not a CPU or a GPU chip. Phones, consoles and business computers
 * match by family name and storage size. Parts and monitors match by manufacturer part number, or by
 * every distinctive word of the model name.
 */
final class SkuIndex {
    static final Set<Category> DEVICES =
            Set.of(Category.SMARTPHONE, Category.CONSOLE, Category.LAPTOP, Category.DESKTOP);
    private static final Pattern STORAGE = Pattern.compile("\\b(\\d{2,4}) ?gb\\b|\\b([12]) ?tb\\b");
    /** A following word that names a different model ("iphone 14" is not "iphone 14 pro"). */
    private static final Set<String> VARIANTS =
            Set.of("pro", "max", "plus", "mini", "ultra", "fe", "lite", "oled", "digital", "xl", "fold", "s", "x", "2");
    private static final Set<String> FILLER = Set.of("black", "white", "silver", "grey", "gray", "the", "with",
            "and", "series", "edition", "gaming", "desktop", "memory", "ram", "gb", "tb", "atx", "power", "supply");

    private final List<Product> families = new ArrayList<>();
    private final Map<String, Product> partNumbers = new HashMap<>();
    private final Map<String, List<Product>> byRarestWord = new HashMap<>();
    private final Map<String, List<String>> words = new HashMap<>();
    private final List<Product> generic = new ArrayList<>();
    private final Map<String, Long> variantsPerFamily = new HashMap<>();

    SkuIndex(ProductCatalog catalog) {
        Map<String, Integer> frequency = new HashMap<>();
        List<Product> named = new ArrayList<>();
        for (Product p : catalog.all()) {
            if (p.category() == Category.GPU || p.category() == Category.CPU) {
                continue;
            }
            if (p.spec("storageGb") != null || p.category() == Category.CONSOLE
                    || Boolean.TRUE.equals(p.specs().get("identityOnly"))) {
                families.add(p);
                variantsPerFamily.merge(family(p), 1L, Long::sum);
            } else if (Boolean.TRUE.equals(p.specs().get("generic"))) {
                generic.add(p);
            } else {
                named.add(p);
                List<String> own = distinctive(p.brand() + " " + p.model());
                words.put(p.id(), own);
                own.forEach(w -> frequency.merge(w, 1, Integer::sum));
                if (p.specs().get("mpns") instanceof List<?> mpns) {
                    // A real part number has digits; some source records list ordinary words here.
                    mpns.stream().map(m -> compact(m.toString())).filter(m -> m.length() >= 6 && m.matches(".*\\d.*"))
                            .forEach(m -> partNumbers.put(m, p));
                }
            }
        }
        for (Product p : named) {
            words.get(p.id()).stream().min((a, b) -> Integer.compare(frequency.get(a), frequency.get(b)))
                    .ifPresent(rare -> byRarestWord.computeIfAbsent(rare, k -> new ArrayList<>()).add(p));
        }
    }

    List<ProductMatcher.Match> match(String text, String haystack, Category category) {
        Map<String, ProductMatcher.Match> out = new HashMap<>();
        Set<Integer> storage = storageSizes(haystack);
        for (Product p : families) {
            if (category == null || p.category() == category) {
                device(p, haystack, storage, out);
            }
        }
        for (String token : text.split("[\\s,;()\\[\\]]+")) {
            Product p = token.length() >= 6 ? partNumbers.get(compact(token)) : null;
            if (p != null && (category == null || p.category() == category)) {
                add(out, p, 0.95, "manufacturer part number");
            }
        }
        Set<String> present = new java.util.HashSet<>(List.of(haystack.trim().split(" ")));
        for (String word : present) {
            for (Product p : byRarestWord.getOrDefault(word, List.of())) {
                List<String> own = words.get(p.id());
                if ((category == null || p.category() == category) && own.size() >= 3 && present.containsAll(own)) {
                    add(out, p, Math.min(0.92, 0.7 + 0.04 * own.size()), "all model words present");
                }
            }
        }
        for (Product p : generic) {
            if ((category == null || p.category() == category) && genericMatch(p, haystack, storage)) {
                add(out, p, 0.78, "type and capacity");
            }
        }
        return new ArrayList<>(out.values());
    }

    private void device(Product p, String haystack, Set<Integer> storage, Map<String, ProductMatcher.Match> out) {
        String phrase = " " + family(p) + " ";
        int at = haystack.indexOf(phrase);
        if (at < 0) {
            return;
        }
        String rest = haystack.substring(at + phrase.length()).trim();
        if (!rest.isEmpty() && VARIANTS.contains(rest.split(" ")[0])) {
            return;
        }
        double confidence = 0.9;
        String reason = "model name";
        Double size = p.spec("storageGb");
        if (size != null) {
            if (storage.contains(size.intValue())) {
                confidence = 0.97;
                reason = "model name and storage size";
            } else if (!storage.isEmpty()) {
                confidence = 0.4;
                reason = "listing states a different storage size";
            } else if (variantsPerFamily.get(family(p)) > 1) {
                confidence = 0.6;
                reason = "several storage sizes exist; none stated";
            }
        }
        add(out, p, confidence, reason);
    }

    private static boolean genericMatch(Product p, String haystack, Set<Integer> storage) {
        int capacity = p.spec("capacityGb").intValue();
        if (p.category() == Category.RAM) {
            return haystack.contains(" " + p.text("ramType").toLowerCase(Locale.ROOT) + " ")
                    && !haystack.contains(" sodimm ") && !haystack.contains(" so dimm ")
                    && (haystack.contains(" " + capacity + "gb ") || haystack.contains(" " + capacity + " gb "));
        }
        boolean nvme = "NVME".equals(p.text("iface"));
        boolean size = capacity >= 1000 ? storage.contains(capacity / 1000 * 1024) : storage.contains(capacity);
        return size && haystack.contains(" ssd ") && haystack.contains(nvme ? " nvme " : " sata ");
    }

    private static Set<Integer> storageSizes(String haystack) {
        Set<Integer> sizes = new java.util.HashSet<>();
        Matcher m = STORAGE.matcher(haystack);
        while (m.find()) {
            sizes.add(m.group(1) != null ? Integer.parseInt(m.group(1)) : Integer.parseInt(m.group(2)) * 1024);
        }
        return sizes;
    }

    private static String family(Product p) {
        String name = p.text("family") != null ? p.text("family") : p.model();
        return ProductMatcher.normalise(name.replaceAll("\\(.*?\\)| Edition$", "")).trim();
    }

    private static List<String> distinctive(String name) {
        return java.util.Arrays.stream(ProductMatcher.normalise(name).trim().split(" "))
                .filter(w -> w.length() > 1 && !FILLER.contains(w)).distinct().toList();
    }

    private static String compact(String value) {
        return value.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }

    private static void add(Map<String, ProductMatcher.Match> out, Product p, double confidence, String reason) {
        out.merge(p.id(), new ProductMatcher.Match(p.id(), p.displayName(), Math.round(confidence * 100) / 100.0,
                List.of(reason)), (a, b) -> a.confidence() >= b.confidence() ? a : b);
    }
}
