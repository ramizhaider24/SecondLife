package ca.secondlife.worker;

import ca.secondlife.Json;
import ca.secondlife.app.AnalysisService;
import ca.secondlife.app.ComparableImport;
import ca.secondlife.app.Images;
import ca.secondlife.app.Watchlist;
import ca.secondlife.app.MarketData;
import ca.secondlife.infra.BlobStore;
import ca.secondlife.job.Job;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.Function;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** One idempotent handler per job type. */
@Component
public class Handlers {
    private final AnalysisService analysis;
    private final ComparableImport importer;
    private final MarketData market;
    private final BlobStore blobs;
    private final Images images;
    private final Watchlist watchlist;
    private final long chaosDelayMs;
    private final double chaosFailureRate;

    public Handlers(AnalysisService analysis, ComparableImport importer, MarketData market, BlobStore blobs,
                    Images images, Watchlist watchlist,
                    @Value("${secondlife.chaos-delay-ms}") long chaosDelayMs,
                    @Value("${secondlife.chaos-failure-rate}") double chaosFailureRate) {
        this.analysis = analysis;
        this.importer = importer;
        this.market = market;
        this.blobs = blobs;
        this.images = images;
        this.watchlist = watchlist;
        this.chaosDelayMs = chaosDelayMs;
        this.chaosFailureRate = chaosFailureRate;
    }

    Map<Job.Type, Function<Job, String>> all() {
        return Map.of(
                Job.Type.ANALYZE_LISTING, chaos(job -> analysis.analyse(job.payload().get("listingId")).id()),
                Job.Type.IMPORT_COMPARABLES, chaos(this::importComparables),
                Job.Type.ANALYZE_IMAGE, chaos(job -> {
                    images.analyse(job.payload().get("imageId"));
                    return job.payload().get("imageId");
                }),
                Job.Type.REFRESH_WATCHLIST, chaos(job -> watchlist.refresh() + " notification(s)"));
    }

    private Function<Job, String> chaos(Function<Job, String> handler) {
        return job -> {
            if (chaosDelayMs > 0) {
                try {
                    Thread.sleep(chaosDelayMs);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException("interrupted");
                }
            }
            if (ThreadLocalRandom.current().nextDouble() < chaosFailureRate) {
                throw new IllegalStateException("injected failure");
            }
            return handler.apply(job);
        };
    }

    /** Re-running is safe: observation identities are content hashes. */
    private String importComparables(Job job) {
        String key = job.payload().get("blobKey");
        var result = importer.parse(new String(blobs.get(key), StandardCharsets.UTF_8), job.createdAt());
        long added = result.accepted().stream().filter(market::add).count();
        String summaryKey = key + ".result.json";
        blobs.put(summaryKey, Json.write(Map.of("accepted", result.accepted().size(), "added", added,
                "rejected", result.rejected())).getBytes(StandardCharsets.UTF_8), "application/json");
        return summaryKey;
    }
}
