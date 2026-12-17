package ca.secondlife.worker;

import ca.secondlife.app.AppConfig;
import ca.secondlife.infra.Cache;
import ca.secondlife.infra.InfraConfig;
import ca.secondlife.job.Backoff;
import ca.secondlife.job.JobProcessor;
import ca.secondlife.job.JobQueue;
import ca.secondlife.job.JobService;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.SmartLifecycle;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

@SpringBootApplication
@EnableScheduling
@Import({InfraConfig.class, AppConfig.class})
public class WorkerApplication {
    public static void main(String[] args) {
        SpringApplication.run(WorkerApplication.class, args);
    }

    @Bean
    JobProcessor jobProcessor(JobService jobs, Handlers handlers, Clock clock, MeterRegistry metrics,
                              @Value("${secondlife.lease-seconds}") int lease) {
        return new JobProcessor(jobs, handlers.all(), new Backoff(Duration.ofSeconds(2), Duration.ofMinutes(2)),
                Duration.ofSeconds(lease), 5, clock, metrics);
    }

    @Bean
    Consumers consumers(JobQueue jobsQueue, JobQueue imagesQueue, JobProcessor processor,
                        @Value("${secondlife.concurrency}") int concurrency, MeterRegistry metrics) {
        List<QueueConsumer> list = List.of(
                new QueueConsumer("jobs", jobsQueue, processor, concurrency, Duration.ofSeconds(5)),
                new QueueConsumer("images", imagesQueue, processor, 2, Duration.ofSeconds(5)));
        Gauge.builder("secondlife.worker.active", list,
                l -> l.stream().mapToInt(QueueConsumer::active).sum()).register(metrics);
        return new Consumers(list);
    }

    static final class Consumers implements SmartLifecycle {
        private final List<QueueConsumer> list;
        private volatile boolean running;

        Consumers(List<QueueConsumer> list) {
            this.list = list;
        }

        @Override
        public void start() {
            list.forEach(QueueConsumer::start);
            running = true;
        }

        @Override
        public void stop() {
            list.parallelStream().forEach(c -> c.stop(Duration.ofSeconds(20)));
            running = false;
        }

        @Override
        public boolean isRunning() {
            return running;
        }
    }

    @Bean
    Maintenance maintenance(JobService jobs, JobProcessor processor, JobQueue jobsQueue, JobQueue imagesQueue,
                            Cache cache, MeterRegistry metrics) {
        return new Maintenance(jobs, processor, List.of(jobsQueue, imagesQueue), cache, metrics);
    }

    static class Maintenance {
        private static final Logger LOG = LoggerFactory.getLogger(Maintenance.class);
        private final JobService jobs;
        private final JobProcessor processor;
        private final List<JobQueue> queues;
        private final Cache cache;
        private final AtomicLong visible = new AtomicLong();
        private final AtomicLong dead = new AtomicLong();
        private final String instance = UUID.randomUUID().toString().substring(0, 8);

        Maintenance(JobService jobs, JobProcessor processor, List<JobQueue> queues, Cache cache,
                    MeterRegistry metrics) {
            this.jobs = jobs;
            this.processor = processor;
            this.queues = queues;
            this.cache = cache;
            metrics.gauge("secondlife.queue.backlog", visible);
            metrics.gauge("secondlife.queue.deadlettered", dead);
        }

        @Scheduled(fixedDelay = 10_000, initialDelay = 5_000)
        public void monitor() {
            long backlog = 0;
            long failed = 0;
            for (JobQueue queue : queues) {
                for (var message : queue.receiveDeadLetters(10)) {
                    processor.processDeadLetter(queue, message);
                }
                var depth = queue.depth();
                backlog += depth.visible();
                failed += depth.deadLettered();
            }
            visible.set(backlog);
            dead.set(failed);
            // Heartbeat for the operations page; the most recent worker to report wins.
            cache.put("workers", "last heartbeat from " + instance + " at " + Instant.now(), Duration.ofSeconds(30));
        }

        /** The hour bucket makes the job idempotent when several workers schedule it. */
        @Scheduled(fixedDelayString = "${secondlife.refresh-ms:900000}", initialDelay = 120_000)
        public void scheduleWatchlistRefresh() {
            jobs.submit(ca.secondlife.job.Job.Type.REFRESH_WATCHLIST, java.util.Map.of(),
                    "watch-" + System.currentTimeMillis() / 900_000, null);
        }

        @Scheduled(fixedDelay = 60_000, initialDelay = 60_000)
        public void recoverStaleJobs() {
            int requeued = jobs.requeueStale(Duration.ofMinutes(2));
            if (requeued > 0) {
                LOG.info("re-queued {} stale job(s)", requeued);
            }
        }
    }
}
