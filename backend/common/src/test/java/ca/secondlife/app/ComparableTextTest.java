package ca.secondlife.app;

import static org.junit.jupiter.api.Assertions.assertEquals;

import ca.secondlife.condition.Grade;
import org.junit.jupiter.api.Test;

class ComparableTextTest {
    @Test
    void readsTitlePriceOnOneLine() {
        var rows = ComparableText.parse("RTX 3080 10GB like new - $420\nRTX 3080 sold US $380.50\n+$15 shipping");
        assertEquals(2, rows.size());
        assertEquals(420, rows.get(0).price());
        assertEquals(Grade.LIKE_NEW, rows.get(0).grade());
        assertEquals("ASKING", rows.get(0).kind());
        assertEquals("USD", rows.get(1).currency());
        assertEquals("SOLD", rows.get(1).kind());
    }

    @Test
    void readsPriceAboveTitleWithALocationBetweenEntries() {
        var rows = ComparableText.parse("$300\niPhone 13 128GB\nOttawa, ON\n$350\niPhone 13 256GB\nToronto, ON");
        assertEquals(2, rows.size());
        assertEquals("iPhone 13 128GB", rows.get(0).title());
        assertEquals("iPhone 13 256GB", rows.get(1).title());
    }

    @Test
    void readsPriceBelowTitle() {
        var rows = ComparableText.parse("Dell Latitude 7390 laptop\n$175.00\nDell Latitude 5400 laptop\n$1,200");
        assertEquals("Dell Latitude 7390 laptop", rows.get(0).title());
        assertEquals(1200, rows.get(1).price());
    }

    @Test
    void textWithoutPricesGivesNothing() {
        assertEquals(0, ComparableText.parse("great card, message me").size());
    }
}
