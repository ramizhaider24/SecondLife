package ca.secondlife.job;

import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Deterministic queue with visibility timeouts and redrive, for tests. */
public final class InMemoryJobQueue implements JobQueue {
    private static final class Entry {
        String jobId;
        String correlationId;
        int receives;
        long visibleAt;
    }

    private final Map<String, Entry> entries = new LinkedHashMap<>();
    private final Map<String, Entry> dead = new LinkedHashMap<>();
    private final Clock clock;
    private final Duration visibility;
    private final int maxReceives;

    public InMemoryJobQueue(Clock clock, Duration visibility, int maxReceives) {
        this.clock = clock;
        this.visibility = visibility;
        this.maxReceives = maxReceives;
    }

    @Override
    public synchronized void send(String jobId, String correlationId) {
        Entry e = new Entry();
        e.jobId = jobId;
        e.correlationId = correlationId == null ? jobId : correlationId;
        entries.put(UUID.randomUUID().toString(), e);
    }

    @Override
    public synchronized List<Message> receive(int max, Duration wait) {
        List<Message> out = new ArrayList<>();
        var iterator = entries.entrySet().iterator();
        while (iterator.hasNext() && out.size() < max) {
            var next = iterator.next();
            Entry e = next.getValue();
            if (e.visibleAt > clock.millis()) {
                continue;
            }
            if (e.receives >= maxReceives) {
                iterator.remove();
                dead.put(next.getKey(), e);
                continue;
            }
            e.receives++;
            e.visibleAt = clock.millis() + visibility.toMillis();
            out.add(new Message(e.jobId, e.correlationId, next.getKey(), e.receives));
        }
        return out;
    }

    @Override
    public synchronized void delete(Message message) {
        entries.remove(message.receipt());
    }

    @Override
    public synchronized void retryAfter(Message message, Duration delay) {
        Entry e = entries.get(message.receipt());
        if (e != null) {
            e.visibleAt = clock.millis() + delay.toMillis();
        }
    }

    @Override
    public synchronized List<Message> receiveDeadLetters(int max) {
        return dead.entrySet().stream().limit(max)
                .map(d -> new Message(d.getValue().jobId, d.getValue().correlationId, d.getKey(), d.getValue().receives))
                .toList();
    }

    @Override
    public synchronized void deleteDeadLetter(Message message) {
        dead.remove(message.receipt());
    }

    @Override
    public synchronized Depth depth() {
        long visible = entries.values().stream().filter(e -> e.visibleAt <= clock.millis()).count();
        return new Depth(visible, entries.size() - visible, dead.size());
    }
}
