package ca.secondlife.store;

import ca.secondlife.Json;
import ca.secondlife.analysis.Listing;
import ca.secondlife.analysis.Report;
import ca.secondlife.valuation.Observation;
import java.util.List;
import java.util.Optional;

/**
 * Typed access patterns over the single table:
 * <pre>
 * PRODUCT#id  OBS#time#id          comparables and price history, newest first
 * LISTING#id  META                 gsi1: FINGERPRINT#hash  (duplicate descriptions)
 * REPORT#id   V#00001              report versions;  gsi1: REPORTS / createdAt (recent list)
 * USER#local  kind#id              watchlist, portfolio, notifications, profile
 * </pre>
 */
public final class Repository {
    public static final String USER = "USER#local";

    private final Store store;

    public Repository(Store store) {
        this.store = store;
    }

    public Store store() {
        return store;
    }

    /** @return false if an observation with the same identity already exists */
    public boolean addObservation(Observation o) {
        return store.putIfAbsent(Item.of("PRODUCT#" + o.productId(), "OBS#" + o.observedAt() + "#" + o.id(),
                Json.write(o)));
    }

    public List<Observation> observations(String productId, int max) {
        return store.queryAll("PRODUCT#" + productId, "OBS#", max).stream()
                .map(i -> Json.read(i.data(), Observation.class)).toList();
    }

    public Store.Page observationPage(String productId, int limit, String cursor) {
        return store.query("PRODUCT#" + productId, "OBS#", limit, cursor, true);
    }

    public void saveListing(Listing listing, String fingerprint) {
        store.put(Item.of("LISTING#" + listing.id(), "META", Json.write(listing))
                .indexed("FINGERPRINT#" + fingerprint, listing.id()));
    }

    public Optional<Listing> listing(String id) {
        return store.get("LISTING#" + id, "META").map(i -> Json.read(i.data(), Listing.class));
    }

    public int listingsWithFingerprint(String fingerprint, String excludeId) {
        return (int) store.queryIndex("FINGERPRINT#" + fingerprint, 50, null, true).items().stream()
                .filter(i -> !i.gsi1sk().equals(excludeId)).count();
    }

    /** Idempotent: a redelivered job writes the same report version at most once. */
    public void saveReport(Report report) {
        store.putIfAbsent(Item.of("REPORT#" + report.id(), "V#%05d".formatted(report.version()), Json.write(report))
                .indexed("REPORTS", report.createdAt() + "#" + report.id()));
    }

    public Optional<Report> latestReport(String id) {
        return store.query("REPORT#" + id, "V#", 1, null, true).items().stream().findFirst()
                .map(i -> Json.read(i.data(), Report.class));
    }

    public Store.Page recentReports(int limit, String cursor) {
        return store.queryIndex("REPORTS", limit, cursor, true);
    }

    public void saveUser(String kind, String id, Object value) {
        store.put(Item.of(USER, kind + "#" + id, Json.write(value)));
    }

    public boolean createUser(String kind, String id, Object value) {
        return store.putIfAbsent(Item.of(USER, kind + "#" + id, Json.write(value)));
    }

    public <T> Optional<T> user(String kind, String id, Class<T> type) {
        return store.get(USER, kind + "#" + id).map(i -> Json.read(i.data(), type));
    }

    public <T> List<T> users(String kind, Class<T> type) {
        return store.queryAll(USER, kind + "#", 500).stream().map(i -> Json.read(i.data(), type)).toList();
    }

    public void deleteUser(String kind, String id) {
        store.delete(USER, kind + "#" + id);
    }
}
