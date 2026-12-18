package ca.secondlife.store;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/** Minimal key-value contract matching the DynamoDB access patterns this application uses. */
public interface Store {
    record Page(List<Item> items, String nextCursor) {
    }

    Optional<Item> get(String pk, String sk);

    void put(Item item);

    /** @return false when an item with this key already exists */
    boolean putIfAbsent(Item item);

    /** Writes {@code item} only if the stored version is {@code item.version() - 1}. */
    boolean replace(Item item);

    void delete(String pk, String sk);

    /** Items of one partition whose sort key starts with {@code skPrefix}. */
    Page query(String pk, String skPrefix, int limit, String cursor, boolean newestFirst);

    Page queryIndex(String gsi1pk, int limit, String cursor, boolean newestFirst);

    /** Every item; used only for local export and deletion. */
    List<Item> scan();

    /** Deletes every item, a page at a time, and returns how many there were. */
    int deleteAll();

    boolean ping();

    default List<Item> queryAll(String pk, String skPrefix, int max) {
        List<Item> out = new ArrayList<>();
        String cursor = null;
        do {
            Page page = query(pk, skPrefix, Math.min(100, max - out.size()), cursor, true);
            out.addAll(page.items());
            cursor = page.nextCursor();
        } while (cursor != null && out.size() < max);
        return out;
    }
}
