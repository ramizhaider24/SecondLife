package ca.secondlife.job;

import ca.secondlife.Json;
import ca.secondlife.store.Item;
import ca.secondlife.store.Store;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Creates and tracks jobs. The job record is written before the message is sent, so a failed send
 * leaves a PENDING job that {@link #requeueStale} recovers.
 */
public final class JobService {
    private static final Logger LOG = LoggerFactory.getLogger(JobService.class);
    private static final Duration IDEMPOTENCY_TTL = Duration.ofHours(24);

    private final Store store;
    private final JobQueue queue;
    private final JobQueue imageQueue;
    private final Clock clock;

    public JobService(Store store, JobQueue queue, JobQueue imageQueue, Clock clock) {
        this.store = store;
        this.queue = queue;
        this.imageQueue = imageQueue;
        this.clock = clock;
    }

    public Job submit(Job.Type type, Map<String, String> payload, String idempotencyKey, String correlationId) {
        Instant now = clock.instant();
        String id = UUID.randomUUID().toString();
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            String pk = "IDEM#" + type + "#" + idempotencyKey;
            Item claim = Item.of(pk, "META", id).expiring(now.plus(IDEMPOTENCY_TTL));
            if (!store.putIfAbsent(claim)) {
                String existing = store.get(pk, "META").orElseThrow().data();
                Optional<Job> job = find(existing);
                if (job.isPresent()) {
                    return job.get();
                }
                id = existing; // the earlier request died between claiming the key and writing the job
            }
        }
        Job job = new Job(id, type, Job.Status.PENDING, payload, 0, now, now, null, null, null, correlationId);
        store.putIfAbsent(item(job, 1));
        send(job);
        return job;
    }

    private void send(Job job) {
        try {
            queueFor(job.type()).send(job.id(), job.correlationId());
        } catch (RuntimeException e) {
            LOG.warn("enqueue failed for job {}; the sweeper will retry", job.id(), e);
        }
    }

    public JobQueue queueFor(Job.Type type) {
        return type == Job.Type.ANALYZE_IMAGE ? imageQueue : queue;
    }

    public Optional<Job> find(String id) {
        return store.get("JOB#" + id, "META").map(i -> Json.read(i.data(), Job.class));
    }

    Optional<Item> findItem(String id) {
        return store.get("JOB#" + id, "META");
    }

    /** Optimistically replaces the job; false if another worker changed it first. */
    boolean update(Item current, Job next) {
        return store.replace(item(next, current.version() + 1));
    }

    public List<Job> byStatus(Job.Status status, int limit) {
        return store.queryIndex("JOBSTATUS#" + status, limit, null, true).items().stream()
                .map(i -> Json.read(i.data(), Job.class)).toList();
    }

    /** Re-enqueues jobs stuck in PENDING, or RUNNING past their lease. Duplicates are harmless. */
    public int requeueStale(Duration olderThan) {
        Instant cutoff = clock.instant().minus(olderThan);
        int count = 0;
        for (Job job : byStatus(Job.Status.PENDING, 100)) {
            if (job.updatedAt().isBefore(cutoff)) {
                send(job);
                count++;
            }
        }
        for (Job job : byStatus(Job.Status.RUNNING, 100)) {
            if (job.leaseUntil() != null && job.leaseUntil().isBefore(cutoff)) {
                send(job);
                count++;
            }
        }
        return count;
    }

    private static Item item(Job job, long version) {
        return new Item("JOB#" + job.id(), "META", "JOBSTATUS#" + job.status(), job.updatedAt() + "#" + job.id(),
                Json.write(job), version, null);
    }
}
