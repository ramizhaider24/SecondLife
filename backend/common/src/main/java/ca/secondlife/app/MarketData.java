package ca.secondlife.app;

import ca.secondlife.Json;
import ca.secondlife.infra.Cache;
import ca.secondlife.store.Repository;
import ca.secondlife.valuation.Observation;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;

/**
 * Read-through cache over comparables. Writes bump a per-product generation so old entries are
 * never read again; the TTL bounds staleness if the cache was unreachable during a write.
 */
public class MarketData {
    private static final Duration TTL = Duration.ofMinutes(5);
    private static final int MAX_COMPARABLES = 500;

    private final Repository repository;
    private final Cache cache;

    public MarketData(Repository repository, Cache cache) {
        this.repository = repository;
        this.cache = cache;
    }

    public List<Observation> observations(String productId) {
        String key = "obs:" + productId + ":" + cache.get("gen:" + productId).orElse("0");
        var cached = cache.get(key);
        if (cached.isPresent()) {
            return Arrays.asList(Json.read(cached.get(), Observation[].class));
        }
        List<Observation> loaded = repository.observations(productId, MAX_COMPARABLES);
        cache.put(key, Json.write(loaded), TTL);
        return loaded;
    }

    public boolean add(Observation observation) {
        boolean added = repository.addObservation(observation);
        if (added) {
            cache.increment("gen:" + observation.productId(), Duration.ofDays(30));
        }
        return added;
    }
}
