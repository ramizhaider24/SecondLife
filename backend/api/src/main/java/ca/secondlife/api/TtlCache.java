package ca.secondlife.api;

import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.function.LongSupplier;

/**
 * A very small time-to-live cache: each key keeps its value for {@code ttlMillis}, and callers that miss at the
 * same moment share one load instead of each hitting the database. The size limit is soft: when the map is
 * full it is emptied, which is cheap and good enough for a handful of distinct pages; callers racing at that
 * moment can overshoot it by at most the number of threads.
 */
final class TtlCache<K, V> {
    private record Entry<V>(long at, V value) {
    }

    private final ConcurrentHashMap<K, Entry<V>> entries = new ConcurrentHashMap<>();
    private final long ttlMillis;
    private final int maxEntries;
    private final LongSupplier clockMillis;

    TtlCache(long ttlMillis, int maxEntries, LongSupplier clockMillis) {
        this.ttlMillis = ttlMillis;
        this.maxEntries = maxEntries;
        this.clockMillis = clockMillis;
    }

    V get(K key, Function<K, V> loader) {
        Entry<V> hit = entries.get(key);
        if (hit != null && clockMillis.getAsLong() - hit.at() < ttlMillis) {
            return hit.value();
        }
        if (entries.size() >= maxEntries) {
            entries.clear();
        }
        // compute() makes concurrent misses on one key wait for a single load.
        return entries.compute(key, (k, current) -> {
            long now = clockMillis.getAsLong();
            if (current != null && now - current.at() < ttlMillis) {
                return current;
            }
            return new Entry<>(now, loader.apply(k));
        }).value();
    }

    /** Forgets everything, so the next read of any key loads afresh. */
    void clear() {
        entries.clear();
    }

    int size() {
        return entries.size();
    }
}
