package ca.secondlife.store;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;

/** Thread-safe store with the same semantics as {@link DynamoStore}, for tests. */
public final class InMemoryStore implements Store {
    private final Map<String, Item> items = new ConcurrentHashMap<>();

    private static String key(String pk, String sk) {
        return pk + "\u0000" + sk;
    }

    @Override
    public Optional<Item> get(String pk, String sk) {
        return Optional.ofNullable(items.get(key(pk, sk)));
    }

    @Override
    public void put(Item item) {
        items.put(key(item.pk(), item.sk()), item);
    }

    @Override
    public boolean putIfAbsent(Item item) {
        return items.putIfAbsent(key(item.pk(), item.sk()), item) == null;
    }

    @Override
    public boolean replace(Item item) {
        boolean[] done = {false};
        items.computeIfPresent(key(item.pk(), item.sk()), (k, old) -> {
            if (old.version() == item.version() - 1) {
                done[0] = true;
                return item;
            }
            return old;
        });
        return done[0];
    }

    @Override
    public void delete(String pk, String sk) {
        items.remove(key(pk, sk));
    }

    @Override
    public Page query(String pk, String skPrefix, int limit, String cursor, boolean newestFirst) {
        return page(items.values().stream().filter(i -> i.pk().equals(pk) && i.sk().startsWith(skPrefix)).toList(),
                Item::sk, limit, cursor, newestFirst);
    }

    @Override
    public Page queryIndex(String gsi1pk, int limit, String cursor, boolean newestFirst) {
        return page(items.values().stream().filter(i -> gsi1pk.equals(i.gsi1pk())).toList(),
                i -> i.gsi1sk() + "\u0000" + i.pk() + "\u0000" + i.sk(), limit, cursor, newestFirst);
    }

    private static Page page(List<Item> matches, Function<Item, String> order, int limit, String cursor,
                             boolean newestFirst) {
        Comparator<String> comparator = newestFirst ? Comparator.reverseOrder() : Comparator.naturalOrder();
        List<Item> sorted = matches.stream().sorted(Comparator.comparing(order, comparator))
                .filter(i -> cursor == null || comparator.compare(order.apply(i), cursor) > 0).toList();
        if (sorted.size() <= limit) {
            return new Page(new ArrayList<>(sorted), null);
        }
        List<Item> slice = new ArrayList<>(sorted.subList(0, limit));
        return new Page(slice, order.apply(slice.get(limit - 1)));
    }

    @Override
    public List<Item> scan() {
        return new ArrayList<>(items.values());
    }

    @Override
    public int deleteAll() {
        int n = items.size();
        items.clear();
        return n;
    }

    @Override
    public boolean ping() {
        return true;
    }
}
