package ca.secondlife.api;

import ca.secondlife.Fx;
import ca.secondlife.Json;
import ca.secondlife.app.DemoData;
import ca.secondlife.app.MarketData;
import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.infra.BlobStore;
import ca.secondlife.infra.Cache;
import ca.secondlife.job.Job;
import ca.secondlife.job.JobQueue;
import ca.secondlife.job.JobService;
import ca.secondlife.store.Item;
import ca.secondlife.store.Store;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/v1")
class DataController {
    private final Store store;
    private final BlobStore blobs;
    private final Cache cache;
    private final MarketData market;
    private final ProductCatalog catalog;
    private final Fx fx;
    private final Clock clock;
    private final JobService jobs;
    private final JobQueue jobsQueue;
    private final JobQueue imagesQueue;
    private final Path dataDir;

    DataController(Store store, BlobStore blobs, Cache cache, MarketData market, ProductCatalog catalog, Fx fx,
                   Clock clock, JobService jobs, JobQueue jobsQueue, JobQueue imagesQueue,
                   @Value("${secondlife.data-dir}") String dataDir) {
        this.store = store;
        this.blobs = blobs;
        this.cache = cache;
        this.market = market;
        this.catalog = catalog;
        this.fx = fx;
        this.clock = clock;
        this.jobs = jobs;
        this.jobsQueue = jobsQueue;
        this.imagesQueue = imagesQueue;
        this.dataDir = Path.of(dataDir);
    }

    @PostMapping("/demo/seed")
    Map<String, Object> seed() throws InterruptedException {
        var observations = DemoData.generate(catalog, fx, LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC), 24);
        try (var pool = Executors.newFixedThreadPool(8)) {
            var results = pool.invokeAll(observations.stream()
                    .map(o -> (Callable<Boolean>) () -> market.add(o)).toList());
            long added = results.stream().filter(Future::resultNow).count();
            return Map.of("generated", observations.size(), "added", added, "dataset", "DEMO", "notice", DemoData.SOURCE);
        }
    }

    @GetMapping("/datasources")
    Map<String, Object> dataSources() throws IOException {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("registry", Json.MAPPER.readTree(Files.readString(dataDir.resolve("reference/sources.json"))));
        out.put("catalogQuality", Json.MAPPER.readTree(Files.readString(dataDir.resolve("catalog/quality-report.json"))));
        out.put("fx", fx);
        return out;
    }

    record Stored(String pk, String sk, JsonNode data) {
    }

    /** Everything the user has stored, excluding synthetic data and internal bookkeeping. */
    @GetMapping("/data/export")
    List<Stored> export() {
        return store.scan().stream()
                .filter(i -> !i.pk().startsWith("IDEM#") && !i.pk().startsWith("JOB#"))
                .filter(i -> !i.sk().contains("#demo-"))
                .map(i -> new Stored(i.pk(), i.sk(), Json.MAPPER.readTree(i.data()))).toList();
    }

    @DeleteMapping("/data")
    Map<String, Object> delete(@RequestParam(defaultValue = "") String confirm) {
        if (!confirm.equals("DELETE")) {
            throw new IllegalArgumentException("pass confirm=DELETE to erase all local data");
        }
        List<Item> items = store.scan();
        items.forEach(i -> store.delete(i.pk(), i.sk()));
        List<String> keys = blobs.list("");
        keys.forEach(blobs::delete);
        return Map.of("records", items.size(), "files", keys.size());
    }

    @GetMapping("/ops/summary")
    Map<String, Object> operations() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("services", Map.of("database", store.ping(), "cache", cache.ping(), "objectStorage", blobs.ping()));
        out.put("queues", Map.of("jobs", depth(jobsQueue), "images", depth(imagesQueue)));
        Map<String, Object> byStatus = new LinkedHashMap<>();
        for (Job.Status status : Job.Status.values()) {
            byStatus.put(status.name(), jobs.byStatus(status, 100).size());
        }
        out.put("jobs", byStatus);
        out.put("recentFailures", jobs.byStatus(Job.Status.FAILED, 10));
        List<Job> done = jobs.byStatus(Job.Status.SUCCEEDED, 100);
        out.put("recentLatencyMs", done.stream()
                .mapToLong(j -> Duration.between(j.createdAt(), j.updatedAt()).toMillis()).sorted().toArray());
        out.put("completedLastMinute", done.stream()
                .filter(j -> j.updatedAt().isAfter(clock.instant().minusSeconds(60))).count());
        out.put("worker", cache.get("workers").orElse(null));
        return out;
    }

    private Object depth(JobQueue queue) {
        try {
            return queue.depth();
        } catch (RuntimeException e) {
            return Map.of("error", "unavailable");
        }
    }
}
