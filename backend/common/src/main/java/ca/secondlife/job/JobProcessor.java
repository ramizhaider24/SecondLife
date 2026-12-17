package ca.secondlife.job;

import ca.secondlife.Json;
import ca.secondlife.store.Item;
import io.opentelemetry.api.GlobalOpenTelemetry;
import io.opentelemetry.api.trace.SpanKind;
import io.opentelemetry.context.Context;
import io.opentelemetry.context.propagation.TextMapGetter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.Function;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;

/**
 * Handles one delivery with at-least-once semantics. Handlers must be idempotent: a crash after the
 * handler's writes but before the status update causes the handler to run again.
 */
public final class JobProcessor {
    private static final Logger LOG = LoggerFactory.getLogger(JobProcessor.class);

    public enum Outcome { SUCCEEDED, RETRY, FAILED, DUPLICATE, BUSY, MISSING }

    private final JobService jobs;
    private final Map<Job.Type, Function<Job, String>> handlers;
    private final Backoff backoff;
    private final Duration lease;
    private final int maxAttempts;
    private final Clock clock;
    private final MeterRegistry metrics;

    public JobProcessor(JobService jobs, Map<Job.Type, Function<Job, String>> handlers, Backoff backoff,
                        Duration lease, int maxAttempts, Clock clock, MeterRegistry metrics) {
        this.jobs = jobs;
        this.handlers = handlers;
        this.backoff = backoff;
        this.lease = lease;
        this.maxAttempts = maxAttempts;
        this.clock = clock;
        this.metrics = metrics;
    }

    public Outcome process(JobQueue queue, JobQueue.Message message) {
        MDC.put("correlationId", message.correlationId());
        MDC.put("jobId", message.jobId());
        var span = GlobalOpenTelemetry.getTracer("secondlife").spanBuilder("process job")
                .setParent(senderContext(message.traceparent()))
                .setSpanKind(SpanKind.CONSUMER)
                .setAttribute("job.id", message.jobId())
                .startSpan();
        try (var scope = span.makeCurrent()) {
            Outcome outcome = handle(queue, message);
            span.setAttribute("job.outcome", outcome.name());
            metrics.counter("secondlife.jobs.processed", "outcome", outcome.name()).increment();
            return outcome;
        } finally {
            MDC.remove("correlationId");
            MDC.remove("jobId");
            span.end();
        }
    }

    private static Context senderContext(String traceparent) {
        if (traceparent == null) {
            return Context.current();
        }
        return GlobalOpenTelemetry.getPropagators().getTextMapPropagator()
                .extract(Context.root(), java.util.Map.of("traceparent", traceparent), new TextMapGetter<>() {
                    @Override
                    public Iterable<String> keys(java.util.Map<String, String> carrier) {
                        return carrier.keySet();
                    }

                    @Override
                    public String get(java.util.Map<String, String> carrier, String key) {
                        return carrier == null ? null : carrier.get(key);
                    }
                });
    }

    private Outcome handle(JobQueue queue, JobQueue.Message message) {
        Item item = jobs.findItem(message.jobId()).orElse(null);
        if (item == null) {
            queue.delete(message);
            return Outcome.MISSING;
        }
        Job job = Json.read(item.data(), Job.class);
        if (job.finished()) {
            queue.delete(message);
            return Outcome.DUPLICATE;
        }
        Instant now = clock.instant();
        if (job.status() == Job.Status.RUNNING && job.leaseUntil() != null && job.leaseUntil().isAfter(now)) {
            return Outcome.BUSY; // leave it: it reappears if the current owner dies
        }
        int attempt = job.attempts() + 1;
        Job running = job.with(Job.Status.RUNNING, attempt, now, now.plus(lease), null, null);
        if (!jobs.update(item, running)) {
            return Outcome.BUSY;
        }
        metrics.timer("secondlife.jobs.queue.latency", "type", job.type().name())
                .record(Duration.between(job.createdAt(), now));
        Timer.Sample sample = Timer.start(metrics);
        try {
            String result = handlers.get(job.type()).apply(running);
            finish(running, Job.Status.SUCCEEDED, result, null);
            queue.delete(message);
            return Outcome.SUCCEEDED;
        } catch (PermanentJobException | IllegalArgumentException e) {
            finish(running, Job.Status.FAILED, null, e.getMessage());
            queue.delete(message);
            return Outcome.FAILED;
        } catch (RuntimeException e) {
            LOG.warn("job {} attempt {} failed", job.id(), attempt, e);
            String error = e.getClass().getSimpleName() + ": " + e.getMessage();
            if (attempt >= maxAttempts) {
                finish(running, Job.Status.FAILED, null, error);
                return Outcome.FAILED; // message stays and is redriven to the dead-letter queue
            }
            finish(running, Job.Status.PENDING, null, error);
            queue.retryAfter(message, backoff.delay(attempt, ThreadLocalRandom.current()));
            return Outcome.RETRY;
        } finally {
            sample.stop(metrics.timer("secondlife.jobs.duration", "type", job.type().name()));
        }
    }

    private void finish(Job running, Job.Status status, String result, String error) {
        Item current = jobs.findItem(running.id()).orElseThrow();
        jobs.update(current, running.with(status, running.attempts(), clock.instant(), null, result, error));
    }

    /** Marks jobs whose messages exhausted redelivery (for example after repeated worker crashes). */
    public void processDeadLetter(JobQueue queue, JobQueue.Message message) {
        jobs.findItem(message.jobId()).ifPresent(item -> {
            Job job = Json.read(item.data(), Job.class);
            if (!job.finished()) {
                jobs.update(item, job.with(Job.Status.FAILED, job.attempts(), clock.instant(), null, null,
                        job.error() != null ? job.error() : "exceeded maximum deliveries"));
            }
        });
        metrics.counter("secondlife.jobs.deadlettered").increment();
        queue.deleteDeadLetter(message);
    }
}
