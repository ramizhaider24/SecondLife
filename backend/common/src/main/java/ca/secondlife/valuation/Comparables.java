package ca.secondlife.valuation;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Source of comparable prices; {@link #ofAll} lets a remote source answer in one batch. */
@FunctionalInterface
public interface Comparables {
    List<Observation> of(String productId);

    default Map<String, List<Observation>> ofAll(List<String> productIds) {
        Map<String, List<Observation>> out = new LinkedHashMap<>();
        productIds.forEach(id -> out.put(id, of(id)));
        return out;
    }
}
