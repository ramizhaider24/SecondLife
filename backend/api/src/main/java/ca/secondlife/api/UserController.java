package ca.secondlife.api;

import ca.secondlife.app.Images;
import ca.secondlife.app.Portfolio;
import ca.secondlife.app.Watchlist;
import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.condition.Condition;
import ca.secondlife.infra.BlobStore;
import ca.secondlife.job.Job;
import ca.secondlife.job.JobService;
import ca.secondlife.store.Repository;
import ca.secondlife.valuation.Observation;
import ca.secondlife.valuation.Valuation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Watchlist, notifications, portfolio, uploads and bulk imports. */
@RestController
@RequestMapping("/api/v1")
class UserController {
    private final Repository repository;
    private final ProductCatalog catalog;
    private final Watchlist watchlist;
    private final Portfolio portfolio;
    private final Images images;
    private final JobService jobs;
    private final BlobStore blobs;
    private final Clock clock;

    UserController(Repository repository, ProductCatalog catalog, Watchlist watchlist, Portfolio portfolio,
                   Images images, JobService jobs, BlobStore blobs, Clock clock) {
        this.repository = repository;
        this.catalog = catalog;
        this.watchlist = watchlist;
        this.portfolio = portfolio;
        this.images = images;
        this.jobs = jobs;
        this.blobs = blobs;
        this.clock = clock;
    }

    record WatchRequest(@NotBlank String productId, String reportId, @Positive Double targetPriceCad,
                        Observation.Dataset dataset) {
    }

    @GetMapping("/watchlist")
    List<Watchlist.Watch> watches() {
        return watchlist.list();
    }

    @PostMapping("/watchlist")
    @ResponseStatus(HttpStatus.CREATED)
    Watchlist.Watch watch(@Valid @RequestBody WatchRequest r) {
        catalog.require(r.productId());
        String id = UUID.randomUUID().toString();
        Integer score = r.reportId() == null ? null
                : repository.latestReport(r.reportId()).map(x -> x.deal().score()).orElse(null);
        var watch = new Watchlist.Watch(id, r.productId(), r.reportId(), r.targetPriceCad(),
                r.dataset() == null ? Observation.Dataset.REAL : r.dataset(), null, score, clock.instant(), List.of());
        repository.saveUser("WATCH", id, watch);
        return watch;
    }

    @DeleteMapping("/watchlist/{id}")
    void unwatch(@PathVariable String id) {
        repository.deleteUser("WATCH", id);
    }

    @PostMapping("/watchlist/refresh")
    Map<String, Integer> refresh() {
        return Map.of("notifications", watchlist.refresh());
    }

    @GetMapping("/notifications")
    List<Watchlist.Notification> notifications() {
        return repository.users("NOTIF", Watchlist.Notification.class).stream()
                .sorted(Comparator.comparing(Watchlist.Notification::createdAt).reversed()).toList();
    }

    @DeleteMapping("/notifications/{id}")
    void dismiss(@PathVariable String id) {
        repository.deleteUser("NOTIF", id);
    }

    record AssetRequest(@NotBlank String productId, @Positive double purchasePriceCad,
                        @PastOrPresent LocalDate purchaseDate, Condition condition, Observation.Dataset dataset) {
    }

    record Holding(Portfolio.Asset asset, String name, Valuation valuation, Portfolio.SellingAdvice selling) {
    }

    @PostMapping("/portfolio")
    @ResponseStatus(HttpStatus.CREATED)
    Holding add(@Valid @RequestBody AssetRequest r) {
        catalog.require(r.productId());
        var asset = new Portfolio.Asset(UUID.randomUUID().toString(), r.productId(), r.purchasePriceCad(),
                r.purchaseDate() == null ? today() : r.purchaseDate(), r.condition(),
                r.dataset() == null ? Observation.Dataset.REAL : r.dataset(), List.of());
        repository.saveUser("ASSET", asset.id(), asset);
        return holding(asset);
    }

    @GetMapping("/portfolio")
    List<Holding> holdings() {
        return repository.users("ASSET", Portfolio.Asset.class).stream().map(this::holding).toList();
    }

    @DeleteMapping("/portfolio/{id}")
    void remove(@PathVariable String id) {
        repository.deleteUser("ASSET", id);
    }

    private LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC);
    }

    /** Values the item now and keeps at most one history point per day. */
    private Holding holding(Portfolio.Asset asset) {
        var product = catalog.require(asset.productId());
        Valuation valuation = portfolio.value(product, asset.condition(), asset.dataset());
        Portfolio.Asset current = asset;
        if (valuation.status() == Valuation.Status.OK) {
            var history = new ArrayList<>(asset.history());
            history.removeIf(s -> s.date().equals(today()));
            history.add(new Portfolio.Snapshot(today(), valuation.fairValueCad()));
            current = new Portfolio.Asset(asset.id(), asset.productId(), asset.purchasePriceCad(),
                    asset.purchaseDate(), asset.condition(), asset.dataset(), history);
            if (!history.equals(asset.history())) {
                repository.saveUser("ASSET", asset.id(), current);
            }
        }
        return new Holding(current, product.displayName(), valuation,
                portfolio.sellingAdvice(product, asset.condition(), valuation));
    }

    record Submitted(String jobId, String id) {
    }

    @PostMapping(value = "/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.ACCEPTED)
    Submitted upload(@RequestParam("file") MultipartFile file,
                     @RequestParam(required = false) @Size(max = 64) String listingKey) throws IOException {
        String id = UUID.randomUUID().toString();
        images.store(id, file.getBytes(), listingKey);
        Job job = jobs.submit(Job.Type.ANALYZE_IMAGE, Map.of("imageId", id), null, MDC.get("correlationId"));
        return new Submitted(job.id(), id);
    }

    @GetMapping("/images/{id}")
    Images.Image image(@PathVariable String id) {
        return images.find(id).orElseThrow(() -> new Errors.NotFound("image"));
    }

    record ImportRequest(@NotBlank @Size(max = 1_000_000) String content) {
    }

    @PostMapping("/imports/comparables")
    @ResponseStatus(HttpStatus.ACCEPTED)
    Submitted importComparables(@Valid @RequestBody ImportRequest request) {
        String id = UUID.randomUUID().toString();
        String key = "imports/" + id;
        blobs.put(key, request.content().getBytes(StandardCharsets.UTF_8), "text/plain");
        Job job = jobs.submit(Job.Type.IMPORT_COMPARABLES, Map.of("blobKey", key), null, MDC.get("correlationId"));
        return new Submitted(job.id(), id);
    }

    @GetMapping(value = "/imports/comparables/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
    byte[] importResult(@PathVariable UUID id) {
        try {
            return blobs.get("imports/" + id + ".result.json");
        } catch (software.amazon.awssdk.services.s3.model.NoSuchKeyException e) {
            throw new Errors.NotFound("import result");
        }
    }
}
