package ca.secondlife.infra;

import io.micrometer.core.instrument.MeterRegistry;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import redis.clients.jedis.Jedis;
import redis.clients.jedis.JedisPool;
import redis.clients.jedis.JedisPoolConfig;
import redis.clients.jedis.params.SetParams;

public final class ValkeyCache implements Cache, AutoCloseable {
    private final JedisPool pool;
    private final MeterRegistry metrics;

    public ValkeyCache(String host, int port, MeterRegistry metrics) {
        JedisPoolConfig config = new JedisPoolConfig();
        config.setMaxTotal(32);
        config.setMaxWait(Duration.ofMillis(200));
        this.pool = new JedisPool(config, host, port, 300);
        this.metrics = metrics;
    }

    private <T> T attempt(Function<Jedis, T> action, T fallback) {
        try (Jedis jedis = pool.getResource()) {
            return action.apply(jedis);
        } catch (RuntimeException e) {
            metrics.counter("secondlife.cache.errors").increment();
            return fallback;
        }
    }

    @Override
    public Optional<String> get(String key) {
        Optional<String> value = Optional.ofNullable(attempt(j -> j.get(key), null));
        metrics.counter("secondlife.cache.requests", "result", value.isPresent() ? "hit" : "miss").increment();
        return value;
    }

    @Override
    public Optional<String> peek(String key) {
        return Optional.ofNullable(attempt(j -> j.get(key), null));
    }

    @Override
    public Map<String, String> peekAll(List<String> keys) {
        Map<String, String> found = new HashMap<>();
        if (keys.isEmpty()) {
            return found;
        }
        List<String> values = attempt(j -> j.mget(keys.toArray(String[]::new)), List.of());
        for (int i = 0; i < values.size(); i++) {
            if (values.get(i) != null) {
                found.put(keys.get(i), values.get(i));
            }
        }
        return found;
    }

    @Override
    public Map<String, String> getAll(List<String> keys) {
        Map<String, String> found = peekAll(keys);
        metrics.counter("secondlife.cache.requests", "result", "hit").increment(found.size());
        metrics.counter("secondlife.cache.requests", "result", "miss").increment(keys.size() - found.size());
        return found;
    }

    @Override
    public void put(String key, String value, Duration ttl) {
        attempt(j -> j.set(key, value, SetParams.setParams().px(ttl.toMillis())), null);
    }

    @Override
    public long increment(String key, Duration ttl) {
        return attempt(j -> {
            long count = j.incr(key);
            if (count == 1) {
                j.pexpire(key, ttl.toMillis());
            }
            return count;
        }, -1L);
    }

    @Override
    public boolean ping() {
        return attempt(j -> "PONG".equals(j.ping()), false);
    }

    @Override
    public void close() {
        pool.close();
    }
}
