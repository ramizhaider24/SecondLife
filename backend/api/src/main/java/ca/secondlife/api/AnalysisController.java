package ca.secondlife.api;

import ca.secondlife.Json;
import ca.secondlife.analysis.Listing;
import ca.secondlife.analysis.Report;
import ca.secondlife.app.AnalysisService;
import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.infra.BlobStore;
import ca.secondlife.job.Job;
import ca.secondlife.job.JobService;
import ca.secondlife.listing.Fingerprints;
import ca.secondlife.store.Repository;
import ca.secondlife.valuation.Observation;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
class AnalysisController {
    private final ProductCatalog catalog;
    private final Repository repository;
    private final JobService jobs;
    private final AnalysisService analysis;
    private final BlobStore blobs;
    private final Clock clock;

    AnalysisController(ProductCatalog catalog, Repository repository, JobService jobs, AnalysisService analysis,
                       BlobStore blobs, Clock clock) {
        this.catalog = catalog;
        this.repository = repository;
        this.jobs = jobs;
        this.analysis = analysis;
        this.blobs = blobs;
        this.clock = clock;
    }

    record Accepted(String jobId, String reportId) {
    }

    @PostMapping("/analyses")
    @ResponseStatus(HttpStatus.ACCEPTED)
    Accepted analyse(@Valid @RequestBody Requests.Analyse r,
                     @RequestHeader(name = "Idempotency-Key", required = false) String idempotencyKey) {
        catalog.require(r.productId());
        if (idempotencyKey != null && !idempotencyKey.matches("[A-Za-z0-9._-]{8,100}")) {
            throw new IllegalArgumentException("Idempotency-Key must be 8-100 safe characters");
        }
        // The listing id derives from the idempotency key so a retried request writes the same record.
        String listingId = idempotencyKey == null ? UUID.randomUUID().toString()
                : UUID.nameUUIDFromBytes(idempotencyKey.getBytes(StandardCharsets.UTF_8)).toString();
        if (repository.listing(listingId).isEmpty()) {
            Listing listing = new Listing(listingId, r.productId(), r.title(), r.description(), r.askingPrice(),
                    r.currency() == null ? "CAD" : r.currency(), r.url(), r.source() == null ? "manual" : r.source(),
                    r.region(), r.dataset() == null ? Observation.Dataset.REAL : r.dataset(), r.condition(),
                    r.workload(), r.minVramGb(), r.budgetCad(), r.imageIds() == null ? List.of() : r.imageIds(),
                    clock.instant());
            repository.saveListing(listing, Fingerprints.description(r.description()));
        }
        Job job = jobs.submit(Job.Type.ANALYZE_LISTING, Map.of("listingId", listingId), idempotencyKey,
                MDC.get("correlationId"));
        return new Accepted(job.id(), listingId);
    }

    @GetMapping("/jobs/{id}")
    Job job(@PathVariable String id) {
        return jobs.find(id).orElseThrow(() -> new Errors.NotFound("job"));
    }

    record ReportSummary(String id, String product, Integer score, String verdict, Double askingCad,
                         Double fairValueCad, String dataset, String createdAt) {
    }

    record ReportPage(List<ReportSummary> items, String nextCursor) {
    }

    /**
     * The recent-reports list costs a database query plus parsing every full report. Profiling the read mix showed it
     * was about three quarters of all read time, so each distinct page is kept for one second. Reports written by
     * the worker appear within that second; reports written through this API clear the cache at once.
     */
    private record Cached(long at, ReportPage page) {
    }

    private final java.util.concurrent.ConcurrentHashMap<String, Cached> reportPages = new java.util.concurrent.ConcurrentHashMap<>();
    private static final long REPORT_PAGE_TTL_MS = 1000;

    @GetMapping("/reports")
    ReportPage reports(@RequestParam(defaultValue = "20") int limit, @RequestParam(required = false) String cursor) {
        int bounded = Math.clamp(limit, 1, 100);
        String key = bounded + "|" + cursor;
        long now = System.currentTimeMillis();
        Cached hit = reportPages.get(key);
        if (hit != null && now - hit.at() < REPORT_PAGE_TTL_MS) {
            return hit.page();
        }
        if (reportPages.size() > 200) {
            reportPages.clear();
        }
        ReportPage fresh = loadReports(bounded, cursor);
        reportPages.put(key, new Cached(now, fresh));
        return fresh;
    }

    private ReportPage loadReports(int limit, String cursor) {
        var page = repository.recentReports(limit, cursor);
        // Several versions of one report may be indexed; keep the newest of each.
        var seen = new HashSet<String>();
        var items = page.items().stream().map(i -> Json.read(i.data(), Report.class))
                .filter(r -> seen.add(r.id()))
                .map(r -> new ReportSummary(r.id(), r.product().displayName(), r.deal().score(), r.deal().verdict(),
                        r.askingCad(), r.valuation().fairValueCad(), r.dataset().name(), r.createdAt().toString()))
                .toList();
        return new ReportPage(items, page.nextCursor());
    }

    @GetMapping("/reports/{id}")
    Report report(@PathVariable String id) {
        return repository.latestReport(id).orElseThrow(() -> new Errors.NotFound("report"));
    }

    /** Re-prices immediately after the buyer verifies condition during inspection. */
    @PostMapping("/reports/{id}/reassess")
    Report reassess(@PathVariable String id, @Valid @RequestBody Requests.Reassess request) {
        Report current = report(id);
        Listing l = current.listing();
        Listing updated = new Listing(l.id(), l.productId(), l.title(), l.description(), l.askingPrice(), l.currency(),
                l.url(), l.source(), l.region(), l.dataset(), request.condition(), l.workload(), l.minVramGb(),
                l.budgetCad(), l.imageIds(), l.createdAt());
        repository.saveListing(updated, Fingerprints.description(updated.description()));
        var result = analysis.analyse(updated, current.version() + 1);
        reportPages.clear();
        return result;
    }

    @GetMapping("/reports/{id}/export")
    ResponseEntity<byte[]> export(@PathVariable String id) {
        Report report = report(id);
        byte[] body = Json.MAPPER.writerWithDefaultPrettyPrinter().writeValueAsBytes(report);
        blobs.put("reports/" + report.id() + "-v" + report.version() + ".json", body, "application/json");
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename("secondlife-report-" + report.id() + ".json").build().toString())
                .body(body);
    }
}
