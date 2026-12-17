package ca.secondlife.job;

import java.time.Duration;
import java.util.List;

/** At-least-once queue with visibility timeouts and a dead-letter queue. */
public interface JobQueue {
    record Message(String jobId, String correlationId, String receipt, int receiveCount) {
    }

    record Depth(long visible, long inFlight, long deadLettered) {
    }

    void send(String jobId, String correlationId);

    List<Message> receive(int max, Duration wait);

    void delete(Message message);

    /** Makes the message visible again after {@code delay}. */
    void retryAfter(Message message, Duration delay);

    List<Message> receiveDeadLetters(int max);

    void deleteDeadLetter(Message message);

    Depth depth();
}
