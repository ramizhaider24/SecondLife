package ca.secondlife.infra;

import java.time.Duration;
import java.util.Optional;

/** Best-effort cache: implementations never throw, so an outage only costs performance. */
public interface Cache {
    Optional<String> get(String key);

    void put(String key, String value, Duration ttl);

    /** Atomically increments a counter that expires after {@code ttl}; returns -1 when unavailable. */
    long increment(String key, Duration ttl);

    boolean ping();
}
