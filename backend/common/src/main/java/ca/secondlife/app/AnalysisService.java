package ca.secondlife.app;

import ca.secondlife.analysis.Analyzer;
import ca.secondlife.analysis.Listing;
import ca.secondlife.analysis.Report;
import ca.secondlife.job.PermanentJobException;
import ca.secondlife.listing.Fingerprints;
import ca.secondlife.store.Repository;
import io.micrometer.core.instrument.MeterRegistry;

public class AnalysisService {
    private final Analyzer analyzer;
    private final Repository repository;
    private final MarketData market;
    private final MeterRegistry metrics;

    public AnalysisService(Analyzer analyzer, Repository repository, MarketData market, MeterRegistry metrics) {
        this.analyzer = analyzer;
        this.repository = repository;
        this.market = market;
        this.metrics = metrics;
    }

    /** Builds and stores one report version; safe to repeat for the same listing and version. */
    public Report analyse(Listing listing, int version) {
        int duplicates = listing.description() == null || listing.description().isBlank() ? 0
                : repository.listingsWithFingerprint(Fingerprints.description(listing.description()), listing.id());
        Report report = metrics.timer("secondlife.valuation.duration").record(() ->
                analyzer.analyze(listing.id(), listing, market::observations, duplicates,
                        reusedImages(listing), version));
        repository.saveReport(report);
        return report;
    }

    public Report analyse(String listingId) {
        Listing listing = repository.listing(listingId)
                .orElseThrow(() -> new PermanentJobException("listing no longer exists: " + listingId));
        return analyse(listing, 1);
    }

    private int reusedImages(Listing listing) {
        if (listing.imageIds() == null) {
            return 0;
        }
        return (int) listing.imageIds().stream()
                .map(id -> repository.store().get("IMAGE#" + id, "META"))
                .filter(item -> item.map(i -> ca.secondlife.Json.MAPPER.readTree(i.data())
                        .path("duplicates").size() > 0).orElse(false))
                .count();
    }
}
