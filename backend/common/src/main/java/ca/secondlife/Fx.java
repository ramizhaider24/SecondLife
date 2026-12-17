package ca.secondlife;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.Map;

/** Currency conversion to CAD using a dated rate snapshot. */
public record Fx(LocalDate date, String source, Map<String, Double> cadPer) {

    public static Fx load(Path path) {
        try {
            return Json.read(Files.readString(path), Fx.class);
        } catch (IOException e) {
            throw new UncheckedIOException("cannot read fx rates " + path, e);
        }
    }

    public double toCad(double amount, String currency) {
        Double rate = cadPer.get(currency);
        if (rate == null) {
            throw new IllegalArgumentException("unsupported currency: " + currency);
        }
        return Math.round(amount * rate * 100) / 100.0;
    }
}
