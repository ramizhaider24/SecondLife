package ca.secondlife.compat;

import java.util.List;

/** Specification of a PC part. Any field may be null when unknown. */
public record Part(String id, Type category, String name, Double priceCad, Double performance, String socket,
                   String chipset, String ramType, Integer maxRamGb, Integer capacityGb, String formFactor,
                   Integer m2Slots, Integer sataPorts, String iface, Integer watts, Integer tdpWatts,
                   Integer lengthMm, Integer maxGpuLengthMm, List<String> formFactors, Integer vramGb, String series,
                   List<String> sockets, Integer heightMm, Integer maxCoolerHeightMm) {

    public enum Type { CPU, GPU, MOTHERBOARD, RAM, STORAGE, PSU, CASE, COOLER }

    public static Builder of(String id, Type type, String name) {
        return new Builder(id, type, name);
    }

    /** Keeps construction readable despite the many optional fields. */
    public static final class Builder {
        private final String id;
        private final Type type;
        private final String name;
        private final java.util.Map<String, Object> values = new java.util.HashMap<>();

        private Builder(String id, Type type, String name) {
            this.id = id;
            this.type = type;
            this.name = name;
        }

        public Builder with(String field, Object value) {
            values.put(field, value);
            return this;
        }

        public Part build() {
            java.util.Map<String, Object> all = new java.util.HashMap<>(values);
            all.put("id", id);
            all.put("category", type);
            all.put("name", name);
            return ca.secondlife.Json.MAPPER.convertValue(all, Part.class);
        }
    }
}
