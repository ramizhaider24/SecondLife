package ca.secondlife.condition;

import ca.secondlife.Json;
import ca.secondlife.catalog.Category;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import tools.jackson.core.type.TypeReference;

/** Category-specific condition checks and assumptions, loaded from category-rules.json. */
public record CategoryRules(double expectedLifeYears, double monthlyDepreciation, List<Check> checks) {

    private static final Map<Category, CategoryRules> ALL = load();

    public static CategoryRules forCategory(Category category) {
        return ALL.get(category);
    }

    private static Map<Category, CategoryRules> load() {
        try (InputStream in = CategoryRules.class.getResourceAsStream("/category-rules.json")) {
            String json = new String(in.readAllBytes(), StandardCharsets.UTF_8);
            Map<Category, CategoryRules> parsed =
                    Json.MAPPER.readValue(json, new TypeReference<Map<Category, CategoryRules>>() { });
            return new EnumMap<>(parsed);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
