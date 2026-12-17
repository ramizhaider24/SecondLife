package ca.secondlife.app;

import ca.secondlife.Json;
import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.infra.BlobStore;
import ca.secondlife.job.PermanentJobException;
import ca.secondlife.listing.ProductMatcher;
import ca.secondlife.store.Item;
import ca.secondlife.store.Repository;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import tools.jackson.databind.JsonNode;

/** Uploaded photos and screenshots: storage, analysis and duplicate detection. */
public class Images {
    public static final int MAX_BYTES = 8 * 1024 * 1024;
    /*
     * Thresholds chosen from analytics/bench/vision_bench.py: either test matching marks a duplicate.
     * The hash catches recompression and resizing; the CNN embedding catches crops and rotations.
     */
    static final int DUPLICATE_DISTANCE = 10;
    static final double DUPLICATE_COSINE = 0.93;

    public record Duplicate(String imageId, int distance) {
    }

    public record Image(String id, String contentType, String listingKey, String status, JsonNode analysis,
                        List<Duplicate> duplicates, List<ProductMatcher.Match> matches, Instant createdAt) {
    }

    private final Repository repository;
    private final BlobStore blobs;
    private final ProductCatalog catalog;
    private final AnalyticsClient analytics;
    private final Clock clock;

    public Images(Repository repository, BlobStore blobs, ProductCatalog catalog, AnalyticsClient analytics,
                  Clock clock) {
        this.repository = repository;
        this.blobs = blobs;
        this.catalog = catalog;
        this.analytics = analytics;
        this.clock = clock;
    }

    /** Determines the type from file contents; the client's declared type and name are ignored. */
    public static String sniff(byte[] b) {
        if (b.length > 3 && (b[0] & 0xff) == 0xFF && (b[1] & 0xff) == 0xD8 && (b[2] & 0xff) == 0xFF) {
            return "image/jpeg";
        }
        if (b.length > 8 && (b[0] & 0xff) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') {
            return "image/png";
        }
        if (b.length > 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W'
                && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') {
            return "image/webp";
        }
        throw new IllegalArgumentException("only JPEG, PNG and WebP images are accepted");
    }

    public Image store(String id, byte[] bytes, String listingKey) {
        if (bytes.length == 0 || bytes.length > MAX_BYTES) {
            throw new IllegalArgumentException("image must be between 1 byte and 8 MB");
        }
        String type = sniff(bytes);
        blobs.put("images/" + id, bytes, type);
        Image image = new Image(id, type, listingKey, "PENDING", null, List.of(), List.of(), clock.instant());
        save(image);
        return image;
    }

    public Optional<Image> find(String id) {
        return repository.store().get("IMAGE#" + id, "META").map(i -> Json.read(i.data(), Image.class));
    }

    public void analyse(String id) {
        Image image = find(id).orElseThrow(() -> new PermanentJobException("image no longer exists"));
        JsonNode result = analytics.upload("/images/analyze", blobs.get("images/" + id), image.contentType());
        long hash = Long.parseUnsignedLong(result.get("phash").asString(), 16);
        List<Duplicate> duplicates = new ArrayList<>();
        for (Item other : repository.store().queryIndex("IMAGES", 500, null, true).items()) {
            Image candidate = Json.read(other.data(), Image.class);
            boolean sameListing = image.listingKey() != null && image.listingKey().equals(candidate.listingKey());
            if (candidate.id().equals(id) || sameListing || candidate.analysis() == null) {
                continue;
            }
            int distance = Long.bitCount(hash ^ Long.parseUnsignedLong(candidate.analysis().get("phash").asString(), 16));
            if (isDuplicate(distance, cosine(result.get("embedding"), candidate.analysis().get("embedding")))) {
                duplicates.add(new Duplicate(candidate.id(), distance));
            }
        }
        String text = result.path("ocrText").asString("");
        save(new Image(id, image.contentType(), image.listingKey(), "DONE", result, duplicates,
                text.isBlank() ? List.of() : new ProductMatcher(catalog).match(text, null), image.createdAt()));
    }

    static boolean isDuplicate(int hashDistance, double cosine) {
        return hashDistance <= DUPLICATE_DISTANCE || cosine >= DUPLICATE_COSINE;
    }

    /** Dot product of two unit vectors; 0 when either is missing. */
    static double cosine(JsonNode a, JsonNode b) {
        if (a == null || b == null || a.size() != b.size()) {
            return 0;
        }
        double sum = 0;
        for (int i = 0; i < a.size(); i++) {
            sum += a.get(i).asDouble() * b.get(i).asDouble();
        }
        return sum;
    }

    private void save(Image image) {
        repository.store().put(Item.of("IMAGE#" + image.id(), "META", Json.write(image))
                .indexed("IMAGES", image.createdAt() + "#" + image.id()));
    }
}
