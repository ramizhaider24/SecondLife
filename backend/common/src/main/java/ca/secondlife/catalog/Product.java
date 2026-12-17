package ca.secondlife.catalog;

import java.time.LocalDate;
import java.util.Map;

public record Product(String id, Category category, String brand, String model,
                      Map<String, Object> specs, LocalDate launchDate, Double launchMsrpUsd,
                      Map<String, Object> source, String hash) {

    public Double spec(String key) {
        return specs.get(key) instanceof Number n ? n.doubleValue() : null;
    }

    public String text(String key) {
        return specs.get(key) instanceof String s ? s : null;
    }

    public String displayName() {
        Double vram = spec("vramGb");
        String base = brand + " " + model;
        return category == Category.GPU && vram != null ? base + " " + vram.intValue() + " GB" : base;
    }
}
