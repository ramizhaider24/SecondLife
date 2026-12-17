package ca.secondlife.worker;

import static org.assertj.core.api.Assertions.assertThat;

import ca.secondlife.job.Backoff;
import ca.secondlife.job.InMemoryJobQueue;
import ca.secondlife.job.Job;
import ca.secondlife.job.JobProcessor;
import ca.secondlife.job.JobService;
import ca.secondlife.store.InMemoryStore;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Clock;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class QueueConsumerTest {
    @Test
    void neverExceedsItsConcurrencyAndFinishesInFlightWorkOnStop() throws Exception {
        Clock clock = Clock.systemUTC();
        var queue = new InMemoryJobQueue(clock, Duration.ofSeconds(60), 3);
        var jobs = new JobService(new InMemoryStore(), queue, queue, clock);
        var running = new AtomicInteger();
        var peak = new AtomicInteger();
        var finished = new CountDownLatch(20);
        var processor = new JobProcessor(jobs, Map.of(Job.Type.ANALYZE_LISTING, job -> {
            peak.accumulateAndGet(running.incrementAndGet(), Math::max);
            try {
                Thread.sleep(20);
            } catch (InterruptedException e) {
                throw new IllegalStateException(e);
            }
            running.decrementAndGet();
            finished.countDown();
            return "ok";
        }), new Backoff(Duration.ofSeconds(1), Duration.ofSeconds(2)), Duration.ofSeconds(30), 3, clock,
                new SimpleMeterRegistry());
        for (int i = 0; i < 20; i++) {
            jobs.submit(Job.Type.ANALYZE_LISTING, Map.of(), null, null);
        }
        var consumer = new QueueConsumer("test", queue, processor, 3, Duration.ZERO);
        consumer.start();
        assertThat(finished.await(10, TimeUnit.SECONDS)).isTrue();
        consumer.stop(Duration.ofSeconds(5));
        assertThat(peak.get()).isBetween(2, 3);
        assertThat(consumer.active()).isZero();
        assertThat(queue.depth().visible() + queue.depth().inFlight()).isZero();
    }
}
