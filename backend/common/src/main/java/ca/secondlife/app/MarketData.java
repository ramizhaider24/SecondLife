package ca.secondlife.app;

import ca.secondlife.Json;
import ca.secondlife.infra.Cache;
import ca.secondlife.store.Repository;
import ca.secondlife.valuation.Comparables;
import ca.secondlife.valuation.Observation;
import java.time.Duration;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Read-through cache over comparables. Writes bump a per-product generation so old entries are
 * never read again; the TTL bounds staleness if the cache was unreachable during a write.
 */
public class MarketData implements Comparables {
    private static final Duration TTL = Duration.ofMinutes(5);
    private static final int MAX_COMPARABLES = 500;

    private final Repository repository;
    private final Cache cache;

    public MarketData(Repository repository, Cache cache) {
        this.repository = repository;
        this.cache = cache;
    }

    public List<Observation> observations(String productId) {
        String key = key(productId, cache.peek("gen:" + productId).orElse("0"));
        var cached = cache.get(key);
        return cached.isPresent() ? parse(cached.get()) : load(productId, key);
    }

    @Override
    public List<Observation> of(String productId) {
        return observations(productId);
    }

    /** Two round trips to the cache however many products are asked for. */
    @Override
    public Map<String, List<Observation>> ofAll(List<String> productIds) {
        var generations = cache.peekAll(productIds.stream().map(id -> "gen:" + id).toList());
        List<String> keys = productIds.stream()
                .map(id -> key(id, generations.getOrDefault("gen:" + id, "0"))).toList();
        var cached = cache.getAll(keys);
        Map<String, List<Observation>> out = new LinkedHashMap<>();
        for (int i = 0; i < productIds.size(); i++) {
            String hit = cached.get(keys.get(i));
            out.put(productIds.get(i), hit != null ? parse(hit) : load(productIds.get(i), keys.get(i)));
        }
        return out;
    }

    private static String key(String productId, String generation) {
        return "obs:" + productId + ":" + generation;
    }

    private static List<Observation> parse(String json) {
        return Arrays.asList(Json.read(json, Observation[].class));
    }

    private List<Observation> load(String productId, String key) {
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
