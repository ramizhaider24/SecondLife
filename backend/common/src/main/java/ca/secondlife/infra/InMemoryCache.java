package ca.secondlife.infra;

import java.time.Clock;
import java.time.Duration;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

public final class InMemoryCache implements Cache {
    private record Entry(String value, long expiresAt) {
    }

    private final Map<String, Entry> entries = new ConcurrentHashMap<>();
    private final Clock clock;

    public InMemoryCache(Clock clock) {
        this.clock = clock;
    }

    @Override
    public Optional<String> get(String key) {
        Entry e = entries.get(key);
        return e == null || e.expiresAt <= clock.millis() ? Optional.empty() : Optional.of(e.value);
    }

    @Override
    public void put(String key, String value, Duration ttl) {
        entries.put(key, new Entry(value, clock.millis() + ttl.toMillis()));
    }

    @Override
    public long increment(String key, Duration ttl) {
        Entry next = entries.compute(key, (k, old) -> old == null || old.expiresAt <= clock.millis()
                ? new Entry("1", clock.millis() + ttl.toMillis())
                : new Entry(Long.toString(Long.parseLong(old.value) + 1), old.expiresAt));
        return Long.parseLong(next.value);
    }

    @Override
    public boolean ping() {
        return true;
    }
}
