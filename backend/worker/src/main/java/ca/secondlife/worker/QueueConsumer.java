package ca.secondlife.worker;

import ca.secondlife.job.JobProcessor;
import ca.secondlife.job.JobQueue;
import java.time.Duration;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * One poller feeding virtual threads. The semaphore is the backpressure: the poller only asks the
 * queue for as many messages as it has free slots, so excess work stays in the queue.
 */
public final class QueueConsumer {
    private static final Logger LOG = LoggerFactory.getLogger(QueueConsumer.class);

    private final String name;
    private final JobQueue queue;
    private final JobProcessor processor;
    private final Semaphore slots;
    private final Duration wait;
    private final AtomicInteger active = new AtomicInteger();
    private volatile boolean running;
    private Thread poller;
    private ExecutorService workers;

    public QueueConsumer(String name, JobQueue queue, JobProcessor processor, int concurrency, Duration wait) {
        this.name = name;
        this.queue = queue;
        this.processor = processor;
        this.slots = new Semaphore(concurrency);
        this.wait = wait;
    }

    public int active() {
        return active.get();
    }

    public synchronized void start() {
        running = true;
        workers = Executors.newVirtualThreadPerTaskExecutor();
        poller = Thread.ofPlatform().name("poll-" + name).start(this::poll);
    }

    private void poll() {
        long pause = 250;
        while (running) {
            int free = 0;
            try {
                if (!slots.tryAcquire(200, TimeUnit.MILLISECONDS)) {
                    continue;
                }
                free = 1 + slots.drainPermits();
                if (free > 10) {
                    slots.release(free - 10);
                    free = 10;
                }
                var messages = queue.receive(free, wait);
                for (var message : messages) {
                    free--;
                    active.incrementAndGet();
                    workers.execute(() -> handle(message));
                }
                pause = 250;
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            } catch (RuntimeException e) {
                if (running) {
                    LOG.warn("receive from {} failed; backing off {} ms", name, pause, e);
                    sleep(pause);
                    pause = Math.min(10_000, pause * 2);
                }
            } finally {
                slots.release(free);
            }
        }
    }

    private void handle(JobQueue.Message message) {
        try {
            processor.process(queue, message);
        } catch (RuntimeException e) {
            // The message is not deleted, so it is redelivered after its visibility timeout.
            LOG.error("processing job {} failed unexpectedly", message.jobId(), e);
        } finally {
            active.decrementAndGet();
            slots.release();
        }
    }

    private static void sleep(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    /** Stops polling, then lets in-flight jobs finish. */
    public synchronized void stop(Duration grace) {
        if (!running) {
            return;
        }
        running = false;
        try {
            poller.join(wait.plusSeconds(1));
            workers.shutdown();
            if (!workers.awaitTermination(grace.toMillis(), TimeUnit.MILLISECONDS)) {
                LOG.warn("{}: {} job(s) still running at shutdown; they will be redelivered", name, active.get());
                workers.shutdownNow();
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
