package ca.secondlife.compat;

import ca.secondlife.catalog.Product;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * CPU socket. Uses the value from the source table when present; otherwise a documented rule by
 * model series. Returns null (unknown) for anything the rules do not cover.
 */
public final class Sockets {
    private static final Pattern RYZEN = Pattern.compile("Ryzen \\d (\\d)\\d{3}");
    private static final Pattern CORE = Pattern.compile("Core i\\d-(\\d{1,2})\\d{3}[A-Z]*$");

    private Sockets() {
    }

    public static String of(Product cpu) {
        if (cpu.text("socket") != null) {
            return cpu.text("socket");
        }
        Matcher ryzen = RYZEN.matcher(cpu.model());
        if (ryzen.find()) {
            return switch (ryzen.group(1)) {
                case "1", "2", "3", "4", "5" -> "AM4";
                case "7", "8", "9" -> "AM5";
                default -> null;
            };
        }
        Matcher core = CORE.matcher(cpu.model());
        if (core.find()) {
            return switch (core.group(1)) {
                case "8", "9" -> "LGA1151";
                case "10", "11" -> "LGA1200";
                case "12", "13", "14" -> "LGA1700";
                default -> null;
            };
        }
        return cpu.model().startsWith("Core Ultra") && cpu.model().matches(".* 2\\d\\d.*") ? "LGA1851" : null;
    }

    /** Model series used to warn about BIOS updates, e.g. 5000 or 13. */
    public static String series(Product cpu) {
        Matcher ryzen = RYZEN.matcher(cpu.model());
        if (ryzen.find()) {
            return ryzen.group(1) + "000";
        }
        Matcher core = CORE.matcher(cpu.model());
        return core.find() ? core.group(1) : null;
    }
}
