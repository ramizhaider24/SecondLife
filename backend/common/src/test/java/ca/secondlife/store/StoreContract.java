package ca.secondlife.store;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** Behaviour both Store implementations must share. */
abstract class StoreContract {
    abstract Store store();

    private static String id() {
        return java.util.UUID.randomUUID().toString();
    }

    @Test
    void deleteAllRemovesEverythingAcrossPages() {
        for (int i = 0; i < 450; i++) {
            store().put(Item.of(id(), "M", "" + i));
        }
        assertThat(store().deleteAll()).isGreaterThanOrEqualTo(450);
        assertThat(store().scan()).isEmpty();
    }

    @Test
    void conditionalWrites() {
        String pk = id();
        assertThat(store().putIfAbsent(Item.of(pk, "M", "1"))).isTrue();
        assertThat(store().putIfAbsent(Item.of(pk, "M", "2"))).isFalse();
        Item current = store().get(pk, "M").orElseThrow();
        assertThat(store().replace(current.next("3"))).isTrue();
        assertThat(store().replace(current.next("4"))).isFalse();
        assertThat(store().get(pk, "M").orElseThrow().data()).isEqualTo("3");
    }

    @Test
    void paginatesNewestFirstWithoutRepeats() {
        String pk = id();
        for (int i = 0; i < 7; i++) {
            store().put(Item.of(pk, "OBS#" + i, "" + i));
        }
        store().put(Item.of(pk, "OTHER", "x"));
        var seen = new java.util.ArrayList<String>();
        String cursor = null;
        do {
            var page = store().query(pk, "OBS#", 3, cursor, true);
            page.items().forEach(i -> seen.add(i.data()));
            cursor = page.nextCursor();
        } while (cursor != null);
        assertThat(seen).containsExactly("6", "5", "4", "3", "2", "1", "0");
    }

    @Test
    void queriesTheSecondaryIndexAndDeletes() {
        String pk = id();
        String group = "G#" + pk;
        store().put(Item.of(pk, "a", "A").indexed(group, "1"));
        store().put(Item.of(pk, "b", "B").indexed(group, "2"));
        assertThat(store().queryIndex(group, 10, null, false).items()).extracting(Item::data).containsExactly("A", "B");
        store().delete(pk, "a");
        assertThat(store().get(pk, "a")).isEmpty();
    }
}
