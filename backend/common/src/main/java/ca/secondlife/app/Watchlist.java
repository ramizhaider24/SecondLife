package ca.secondlife.app;

import ca.secondlife.analysis.Report;
import ca.secondlife.store.Repository;
import ca.secondlife.valuation.Observation;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/** Watched products and reports. Alerts are in-app notifications, raised once per change. */
public class Watchlist {
    /** A watch has a product (price target) and optionally a report (deal score changes). */
    public record Watch(String id, String productId, String reportId, Double targetPriceCad,
                        Observation.Dataset dataset, Double lastPriceCad, Integer lastScore, Instant createdAt,
                        List<Portfolio.Snapshot> history) {
    }

    public record Notification(String id, String watchId, String productId, String message, Instant createdAt,
                               boolean read) {
    }

    private final Repository repository;
    private final MarketPrices prices;
    private final AnalysisService analysis;
    private final Clock clock;

    public Watchlist(Repository repository, MarketPrices prices, AnalysisService analysis, Clock clock) {
        this.repository = repository;
        this.prices = prices;
        this.analysis = analysis;
        this.clock = clock;
    }

    public List<Watch> list() {
        return repository.users("WATCH", Watch.class);
    }

    /** Re-reads prices and scores; returns the number of notifications raised. Safe to run twice. */
    public int refresh() {
        int raised = 0;
        LocalDate today = LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC);
        for (Watch watch : list()) {
            var median = prices.median(watch.productId(), watch.dataset());
            Double price = median.isPresent() ? median.getAsDouble() : null;
            Integer score = watch.lastScore();
            if (watch.reportId() != null) {
                Report previous = repository.latestReport(watch.reportId()).orElse(null);
                if (previous != null) {
                    Report next = analysis.analyse(previous.listing(), previous.version() + 1);
                    score = next.deal().score();
                    if (watch.lastScore() != null && score != null && !score.equals(watch.lastScore())) {
                        raised += notify(watch, "score-" + score + "-" + today, "Deal score for "
                                + next.product().displayName() + " changed from " + watch.lastScore() + " to " + score);
                    }
                }
            }
            if (price != null && watch.targetPriceCad() != null && price <= watch.targetPriceCad()
                    && (watch.lastPriceCad() == null || watch.lastPriceCad() > watch.targetPriceCad())) {
                raised += notify(watch, "target-" + Math.round(price), "Typical price is now $" + Math.round(price)
                        + ", at or below your target of $" + Math.round(watch.targetPriceCad()));
            }
            List<Portfolio.Snapshot> history = new ArrayList<>(watch.history() == null ? List.of() : watch.history());
            if (price != null) {
                history.removeIf(s -> s.date().equals(today));
                history.add(new Portfolio.Snapshot(today, price));
            }
            if (!Objects.equals(price, watch.lastPriceCad()) || !Objects.equals(score, watch.lastScore())
                    || history.size() != (watch.history() == null ? 0 : watch.history().size())) {
                repository.saveUser("WATCH", watch.id(), new Watch(watch.id(), watch.productId(), watch.reportId(),
                        watch.targetPriceCad(), watch.dataset(), price, score, watch.createdAt(), history));
            }
        }
        return raised;
    }

    private int notify(Watch watch, String key, String message) {
        String id = watch.id() + "-" + key;
        return repository.createUser("NOTIF", id,
                new Notification(id, watch.id(), watch.productId(), message, clock.instant(), false)) ? 1 : 0;
    }
}
