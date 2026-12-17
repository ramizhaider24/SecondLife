package ca.secondlife.infra;

import io.micrometer.core.instrument.MeterRegistry;
import java.time.Duration;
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
