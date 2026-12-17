package ca.secondlife.catalog;

/** Supported taxonomy. Only categories with {@code catalogBacked} have verified spec data. */
public enum Category {
    GPU(true), CPU(true), MOTHERBOARD(true), RAM(true), STORAGE(true), PSU(true), CASE(true),
    COOLER(true), DESKTOP(true), LAPTOP(true), SMARTPHONE(true), TABLET(false), MONITOR(true), CONSOLE(true);

    private final boolean catalogBacked;

    Category(boolean catalogBacked) {
        this.catalogBacked = catalogBacked;
    }

    public boolean catalogBacked() {
        return catalogBacked;
    }
}
