package ca.secondlife.catalog;

/** Supported taxonomy. Only categories with {@code catalogBacked} have verified spec data. */
public enum Category {
    GPU(true), CPU(true), MOTHERBOARD(false), RAM(false), STORAGE(false), PSU(false), CASE(false),
    DESKTOP(false), LAPTOP(false), SMARTPHONE(false), TABLET(false), MONITOR(false), CONSOLE(false);

    private final boolean catalogBacked;

    Category(boolean catalogBacked) {
        this.catalogBacked = catalogBacked;
    }

    public boolean catalogBacked() {
        return catalogBacked;
    }
}
