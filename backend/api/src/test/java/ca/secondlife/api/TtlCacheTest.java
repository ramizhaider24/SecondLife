package ca.secondlife.api;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;

/** The one-second cache behind the recent-reports list. */
class TtlCacheTest {
    private final AtomicLong now = new AtomicLong(10_000);
    private final AtomicInteger loads = new AtomicInteger();
    private final TtlCache<String, Integer> cache = new TtlCache<>(1000, 3, now::get);

    private Integer load(String key) {
        return loads.incrementAndGet() * 100 + key.length();
    }

    @Test
    void servesTheStoredValueWithinTheTtl() {
        int first = cache.get("a", this::load);
        now.addAndGet(999);
        assertThat(cache.get("a", this::load)).isEqualTo(first);
        assertThat(loads).hasValue(1);
    }

    @Test
    void reloadsOnceTheTtlHasPassed() {
        int first = cache.get("a", this::load);
        now.addAndGet(1000);
        int second = cache.get("a", this::load);
        assertThat(second).isNotEqualTo(first);
        assertThat(loads).hasValue(2);
        assertThat(cache.get("a", this::load)).isEqualTo(second);
        assertThat(loads).hasValue(2);
    }

    @Test
    void keysAreIndependent() {
        cache.get("a", this::load);
        cache.get("bb", this::load);
        assertThat(loads).hasValue(2);
        assertThat(cache.get("a", this::load) % 100).isEqualTo(1);
        assertThat(cache.get("bb", this::load) % 100).isEqualTo(2);
        assertThat(loads).hasValue(2);
    }

    @Test
    void clearForcesAFreshLoad() {
        cache.get("a", this::load);
        cache.clear();
        assertThat(cache.size()).isZero();
        cache.get("a", this::load);
        assertThat(loads).hasValue(2);
    }

    @Test
    void neverGrowsPastItsLimit() {
        for (int i = 0; i < 50; i++) {
            cache.get("k" + i, this::load);
            assertThat(cache.size()).isLessThanOrEqualTo(3);
        }
    }

    @Test
    void aFailedLoadIsNotCachedAndTheNextCallRetries() {
        try {
            cache.get("a", k -> {
                throw new IllegalStateException("database down");
            });
        } catch (IllegalStateException expected) {
            // the caller sees the real error
        }
        assertThat(cache.get("a", this::load)).isEqualTo(100 + 1);
        assertThat(loads).hasValue(1);
    }

    @Test
    void concurrentMissesOnOneKeyShareASingleLoad() throws Exception {
        int threads = 16;
        var pool = Executors.newFixedThreadPool(threads);
        var start = new CountDownLatch(1);
        List<Future<Integer>> results = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            Callable<Integer> call = () -> {
                start.await();
                return cache.get("a", k -> {
                    try {
                        Thread.sleep(50); // a slow database, so every thread arrives while one is loading
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    }
                    return load(k);
                });
            };
            results.add(pool.submit(call));
        }
        start.countDown();
        List<Integer> values = new ArrayList<>();
        for (Future<Integer> f : results) {
            values.add(f.get());
        }
        pool.shutdown();
        assertThat(loads).hasValue(1);
        assertThat(values).hasSize(threads).containsOnly(values.get(0));
    }

    @Test
    void concurrentUseOfManyKeysNeverReturnsAWrongValue() throws Exception {
        var big = new TtlCache<Integer, Integer>(1000, 8, now::get);
        var pool = Executors.newFixedThreadPool(8);
        List<Future<Boolean>> results = new ArrayList<>();
        for (int t = 0; t < 8; t++) {
            results.add(pool.submit(() -> {
                for (int i = 0; i < 5000; i++) {
                    int key = i % 20;
                    if (big.get(key, k -> k * 7) != key * 7) {
                        return false;
                    }
                }
                return true;
            }));
        }
        for (Future<Boolean> f : results) {
            assertThat(f.get()).isTrue();
        }
        pool.shutdown();
        assertThat(big.size()).isLessThanOrEqualTo(8 + 8); // soft limit: racing threads may overshoot by their number
    }
}
