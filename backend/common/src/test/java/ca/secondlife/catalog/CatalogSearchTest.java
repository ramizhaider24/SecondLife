package ca.secondlife.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import ca.secondlife.TestData;
import java.util.Comparator;
import java.util.Locale;
import java.util.stream.Stream;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.api.Test;

/** The fast search must return exactly what a plain scan of every name returns. */
class CatalogSearchTest {
    static Stream<String> queries() {
        return Stream.of("3080", "rtx 3080 ti", "ryzen 5 5600", "iphone 14 pro", "ddr5 32 gb", "b550", "  ", "zzzz", "5", "a");
    }

    @ParameterizedTest
    @MethodSource("queries")
    void matchesAPlainScan(String query) {
        var words = query.toLowerCase(Locale.ROOT).trim().split("\\s+");
        for (Category category : new Category[] {null, Category.GPU, Category.MOTHERBOARD}) {
            var expected = TestData.CATALOG.all().stream()
                    .filter(p -> category == null || p.category() == category)
                    .filter(p -> java.util.Arrays.stream(words).allMatch(p.displayName().toLowerCase(Locale.ROOT)::contains))
                    .sorted(Comparator.comparing(Product::displayName)).toList();
            assertThat(TestData.CATALOG.search(query, category)).containsExactlyElementsOf(expected);
        }
    }

    @Test
    void anUnusedWordFindsNothing() {
        assertThat(TestData.CATALOG.search("qwertyuiop", null)).isEmpty();
    }
}
