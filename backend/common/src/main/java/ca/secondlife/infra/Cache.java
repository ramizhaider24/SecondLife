package ca.secondlife.infra;

import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Best-effort cache: implementations never throw, so an outage only costs performance. */
public interface Cache {
    Optional<String> get(String key);

    void put(String key, String value, Duration ttl);

    /** Atomically increments a counter that expires after {@code ttl}; returns -1 when unavailable. */
    long increment(String key, Duration ttl);

    /** Reads a bookkeeping value (a generation number); excluded from hit-rate metrics. */
    default Optional<String> peek(String key) {
        return get(key);
    }

    /** Present entries only, in one round trip where the implementation supports it. */
    default Map<String, String> getAll(List<String> keys) {
        Map<String, String> found = new HashMap<>();
        keys.forEach(k -> get(k).ifPresent(v -> found.put(k, v)));
        return found;
    }

    default Map<String, String> peekAll(List<String> keys) {
        return getAll(keys);
    }

    boolean ping();
}
