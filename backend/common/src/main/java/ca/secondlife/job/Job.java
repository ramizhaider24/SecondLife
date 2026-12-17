package ca.secondlife.job;

import java.time.Instant;
import java.util.Map;

public record Job(String id, Type type, Status status, Map<String, String> payload, int attempts,
                  Instant createdAt, Instant updatedAt, Instant leaseUntil, String resultRef, String error,
                  String correlationId) {

    public enum Type { ANALYZE_LISTING, IMPORT_COMPARABLES, ANALYZE_IMAGE, FORECAST, REFRESH_WATCHLIST }

    public enum Status { PENDING, RUNNING, SUCCEEDED, FAILED }

    public boolean finished() {
        return status == Status.SUCCEEDED || status == Status.FAILED;
    }

    public Job with(Status next, int newAttempts, Instant now, Instant lease, String result, String failure) {
        return new Job(id, type, next, payload, newAttempts, createdAt, now, lease, result, failure, correlationId);
    }
}
