package ca.secondlife.job;

import java.time.Duration;
import java.util.List;
import software.amazon.awssdk.services.sqs.SqsClient;
import software.amazon.awssdk.services.sqs.model.MessageAttributeValue;
import software.amazon.awssdk.services.sqs.model.MessageSystemAttributeName;
import software.amazon.awssdk.services.sqs.model.QueueAttributeName;

public final class SqsJobQueue implements JobQueue {
    private final SqsClient sqs;
    private final String name;
    private final String deadName;
    private volatile String url;
    private volatile String deadUrl;

    public SqsJobQueue(SqsClient sqs, String name, String deadName) {
        this.sqs = sqs;
        this.name = name;
        this.deadName = deadName;
    }

    private String url() {
        if (url == null) {
            url = sqs.getQueueUrl(b -> b.queueName(name)).queueUrl();
        }
        return url;
    }

    private String deadUrl() {
        if (deadUrl == null) {
            deadUrl = sqs.getQueueUrl(b -> b.queueName(deadName)).queueUrl();
        }
        return deadUrl;
    }

    @Override
    public void send(String jobId, String correlationId) {
        sqs.sendMessage(b -> b.queueUrl(url()).messageBody(jobId).messageAttributes(java.util.Map.of(
                "correlationId", MessageAttributeValue.builder().dataType("String")
                        .stringValue(correlationId == null || correlationId.isBlank() ? jobId : correlationId)
                        .build())));
    }

    @Override
    public List<Message> receive(int max, Duration wait) {
        return receive(url(), max, (int) wait.toSeconds());
    }

    @Override
    public List<Message> receiveDeadLetters(int max) {
        return receive(deadUrl(), max, 0);
    }

    private List<Message> receive(String queueUrl, int max, int waitSeconds) {
        return sqs.receiveMessage(b -> b.queueUrl(queueUrl).maxNumberOfMessages(Math.clamp(max, 1, 10))
                        .waitTimeSeconds(waitSeconds).messageAttributeNames("All")
                        .messageSystemAttributeNames(MessageSystemAttributeName.APPROXIMATE_RECEIVE_COUNT))
                .messages().stream().map(m -> new Message(m.body(),
                        m.messageAttributes().containsKey("correlationId")
                                ? m.messageAttributes().get("correlationId").stringValue() : m.body(),
                        m.receiptHandle(),
                        Integer.parseInt(m.attributes().getOrDefault(
                                MessageSystemAttributeName.APPROXIMATE_RECEIVE_COUNT, "1"))))
                .toList();
    }

    @Override
    public void delete(Message message) {
        sqs.deleteMessage(b -> b.queueUrl(url()).receiptHandle(message.receipt()));
    }

    @Override
    public void deleteDeadLetter(Message message) {
        sqs.deleteMessage(b -> b.queueUrl(deadUrl()).receiptHandle(message.receipt()));
    }

    @Override
    public void retryAfter(Message message, Duration delay) {
        int seconds = (int) Math.max(1, (delay.toMillis() + 999) / 1000);
        sqs.changeMessageVisibility(b -> b.queueUrl(url()).receiptHandle(message.receipt()).visibilityTimeout(seconds));
    }

    @Override
    public Depth depth() {
        var main = sqs.getQueueAttributes(b -> b.queueUrl(url()).attributeNames(QueueAttributeName.ALL)).attributes();
        var dead = sqs.getQueueAttributes(b -> b.queueUrl(deadUrl()).attributeNames(QueueAttributeName.ALL)).attributes();
        return new Depth(count(main.get(QueueAttributeName.APPROXIMATE_NUMBER_OF_MESSAGES)),
                count(main.get(QueueAttributeName.APPROXIMATE_NUMBER_OF_MESSAGES_NOT_VISIBLE)),
                count(dead.get(QueueAttributeName.APPROXIMATE_NUMBER_OF_MESSAGES)));
    }

    private static long count(String value) {
        return value == null ? 0 : Long.parseLong(value);
    }
}
