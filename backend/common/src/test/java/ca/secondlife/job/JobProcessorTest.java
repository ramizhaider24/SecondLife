package ca.secondlife.job;

import static org.assertj.core.api.Assertions.assertThat;

import ca.secondlife.store.InMemoryStore;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class JobProcessorTest {
    static final class MutableClock extends Clock {
        volatile Instant now = Instant.parse("2026-01-01T00:00:00Z");

        void advance(Duration d) {
            now = now.plus(d);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    private final MutableClock clock = new MutableClock();
    private final InMemoryStore store = new InMemoryStore();
    private final InMemoryJobQueue queue = new InMemoryJobQueue(clock, Duration.ofSeconds(60), 3);
    private final JobService jobs = new JobService(store, queue, queue, clock);
    private final AtomicInteger calls = new AtomicInteger();

    private JobProcessor processor(java.util.function.Function<Job, String> handler) {
        return new JobProcessor(jobs, Map.of(Job.Type.ANALYZE_LISTING, job -> {
            calls.incrementAndGet();
            return handler.apply(job);
        }), new Backoff(Duration.ofSeconds(1), Duration.ofSeconds(30)), Duration.ofSeconds(60), 3, clock,
                new SimpleMeterRegistry());
    }

    private Job submit(String key) {
        return jobs.submit(Job.Type.ANALYZE_LISTING, Map.of("listingId", "x"), key, "corr-1");
    }

    private JobQueue.Message receive() {
        return queue.receive(1, Duration.ZERO).getFirst();
    }

    @Test
    void successfulJobIsMarkedAndRemoved() {
        Job job = submit(null);
        assertThat(processor(j -> "report-1").process(queue, receive())).isEqualTo(JobProcessor.Outcome.SUCCEEDED);
        assertThat(jobs.find(job.id()).orElseThrow().resultRef()).isEqualTo("report-1");
        assertThat(queue.depth()).isEqualTo(new JobQueue.Depth(0, 0, 0));
    }

    @Test
    void idempotencyKeyReturnsTheSameJob() {
        assertThat(submit("k").id()).isEqualTo(submit("k").id());
        assertThat(queue.depth().visible()).isEqualTo(1);
    }

    @Test
    void duplicateDeliveryDoesNotRunTheHandlerTwice() {
        Job job = submit(null);
        queue.send(job.id(), "corr-1");
        JobProcessor p = processor(j -> "r");
        p.process(queue, receive());
        assertThat(p.process(queue, receive())).isEqualTo(JobProcessor.Outcome.DUPLICATE);
        assertThat(calls).hasValue(1);
    }

    @Test
    void concurrentDuplicatesRunTheHandlerOnce() throws Exception {
        Job job = submit(null);
        for (int i = 0; i < 15; i++) {
            queue.send(job.id(), "c");
        }
        var messages = queue.receive(16, Duration.ZERO);
        CountDownLatch start = new CountDownLatch(1);
        JobProcessor p = processor(j -> "r");
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            messages.forEach(m -> pool.submit(() -> {
                start.await();
                return p.process(queue, m);
            }));
            start.countDown();
            pool.shutdown();
            assertThat(pool.awaitTermination(10, TimeUnit.SECONDS)).isTrue();
        }
        assertThat(calls).hasValue(1);
    }

    @Test
    void transientFailuresRetryWithBackoffThenDeadLetter() {
        Job job = submit(null);
        JobProcessor p = processor(j -> {
            throw new IllegalStateException("database down");
        });
        assertThat(p.process(queue, receive())).isEqualTo(JobProcessor.Outcome.RETRY);
        assertThat(queue.receive(1, Duration.ZERO)).isEmpty(); // hidden during backoff
        clock.advance(Duration.ofSeconds(2));
        assertThat(p.process(queue, receive())).isEqualTo(JobProcessor.Outcome.RETRY);
        clock.advance(Duration.ofSeconds(3));
        assertThat(p.process(queue, receive())).isEqualTo(JobProcessor.Outcome.FAILED);
        clock.advance(Duration.ofSeconds(61));
        assertThat(queue.receive(1, Duration.ZERO)).isEmpty();
        assertThat(queue.depth().deadLettered()).isEqualTo(1);
        p.processDeadLetter(queue, queue.receiveDeadLetters(1).getFirst());
        assertThat(jobs.find(job.id()).orElseThrow().status()).isEqualTo(Job.Status.FAILED);
        assertThat(calls).hasValue(3);
    }

    @Test
    void invalidInputFailsImmediately() {
        Job job = submit(null);
        assertThat(processor(j -> {
            throw new PermanentJobException("bad");
        }).process(queue, receive())).isEqualTo(JobProcessor.Outcome.FAILED);
        assertThat(jobs.find(job.id()).orElseThrow().error()).isEqualTo("bad");
        assertThat(queue.depth()).isEqualTo(new JobQueue.Depth(0, 0, 0));
    }

    @Test
    void jobAbandonedByACrashedWorkerIsTakenOverAfterItsLease() {
        Job job = submit(null);
        receive(); // delivered to a worker that dies before finishing
        var item = jobs.findItem(job.id()).orElseThrow();
        jobs.update(item, job.with(Job.Status.RUNNING, 1, clock.instant(), clock.instant().plusSeconds(60), null, null));
        queue.send(job.id(), "c");
        JobProcessor p = processor(j -> "r");
        assertThat(p.process(queue, receive())).isEqualTo(JobProcessor.Outcome.BUSY);
        clock.advance(Duration.ofSeconds(61));
        assertThat(p.process(queue, receive())).isEqualTo(JobProcessor.Outcome.SUCCEEDED);
    }

    @Test
    void sweeperRequeuesJobsWhoseMessageWasLost() {
        submit(null);
        queue.delete(receive());
        clock.advance(Duration.ofMinutes(5));
        assertThat(jobs.requeueStale(Duration.ofMinutes(2))).isEqualTo(1);
        assertThat(queue.depth().visible()).isEqualTo(1);
    }

    @Test
    void backoffGrowsAndIsCapped() {
        Backoff b = new Backoff(Duration.ofSeconds(1), Duration.ofSeconds(30));
        Random random = new Random(1);
        assertThat(b.delay(1, random)).isBetween(Duration.ofMillis(500), Duration.ofSeconds(1));
        assertThat(b.delay(4, random)).isBetween(Duration.ofSeconds(4), Duration.ofSeconds(8));
        assertThat(b.delay(50, random)).isBetween(Duration.ofSeconds(15), Duration.ofSeconds(30));
    }
}
