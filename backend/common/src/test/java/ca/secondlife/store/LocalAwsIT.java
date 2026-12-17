package ca.secondlife.store;

import static org.assertj.core.api.Assertions.assertThat;

import ca.secondlife.infra.LocalInfrastructure;
import ca.secondlife.job.SqsJobQueue;
import java.net.URI;
import java.time.Duration;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.utility.DockerImageName;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.awscore.client.builder.AwsClientBuilder;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.sqs.SqsClient;

/** Runs against real DynamoDB Local, ElasticMQ and SeaweedFS containers. */
class LocalAwsIT extends StoreContract {
    static final GenericContainer<?> DYNAMO = container("amazon/dynamodb-local@sha256:6ada631ec7aa5fc83446855eb17233e3dad184fec47477e8140c6c569cfe0c86", 8000);
    static final GenericContainer<?> MQ = container("softwaremill/elasticmq-native@sha256:e4580ab9ad1bd5cd37b4ba04911bc5ccc8cd2d9ab4de56ece65acee71c24e05c", 9324);
    static final GenericContainer<?> S3 = container("chrislusf/seaweedfs@sha256:f26673b1a6c7545d8b68f70513ebe07b71d2c5d1173357039e5b679bcb5ea168", 8333)
            .withCommand("server", "-s3", "-dir=/data");
    static DynamoDbClient dynamo;
    static SqsClient sqs;
    static S3Client s3;
    static Store store;

    @SuppressWarnings("resource")
    private static GenericContainer<?> container(String image, int port) {
        return new GenericContainer<>(DockerImageName.parse(image)).withExposedPorts(port)
                .waitingFor(Wait.forListeningPort());
    }

    private static <B extends AwsClientBuilder<B, C>, C> C client(B builder, GenericContainer<?> c) {
        return builder.endpointOverride(URI.create("http://" + c.getHost() + ":" + c.getFirstMappedPort()))
                .region(Region.CA_CENTRAL_1)
                .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create("local", "local")))
                .build();
    }

    @BeforeAll
    static void start() throws InterruptedException {
        DYNAMO.start();
        MQ.start();
        S3.start();
        dynamo = client(DynamoDbClient.builder(), DYNAMO);
        sqs = client(SqsClient.builder(), MQ);
        s3 = client(S3Client.builder().forcePathStyle(true), S3);
        RuntimeException last = null;
        for (int i = 0; i < 30; i++) {
            try {
                LocalInfrastructure.create(dynamo, sqs, s3);
                last = null;
                break;
            } catch (RuntimeException e) { // SeaweedFS accepts connections before S3 is ready
                last = e;
                Thread.sleep(1000);
            }
        }
        if (last != null) {
            throw last;
        }
        store = new DynamoStore(dynamo, "secondlife");
    }

    @AfterAll
    static void stop() {
        DYNAMO.stop();
        MQ.stop();
        S3.stop();
    }

    @Override
    Store store() {
        return store;
    }

    @Test
    void provisioningIsRepeatable() {
        LocalInfrastructure.create(dynamo, sqs, s3);
        assertThat(store.ping()).isTrue();
    }

    @Test
    void queueRedeliversAndDeadLetters() throws InterruptedException {
        SqsJobQueue queue = new SqsJobQueue(sqs, "secondlife-jobs", "secondlife-jobs-dlq");
        queue.send("job-1", "corr-9");
        for (int delivery = 1; delivery <= 5; delivery++) {
            var message = queue.receive(1, Duration.ofSeconds(5)).getFirst();
            assertThat(message.jobId()).isEqualTo("job-1");
            assertThat(message.correlationId()).isEqualTo("corr-9");
            assertThat(message.receiveCount()).isEqualTo(delivery);
            queue.retryAfter(message, Duration.ofSeconds(1));
            Thread.sleep(1200);
        }
        assertThat(queue.receive(1, Duration.ofSeconds(1))).isEmpty();
        var dead = queue.receiveDeadLetters(1).getFirst();
        assertThat(dead.jobId()).isEqualTo("job-1");
        queue.deleteDeadLetter(dead);
    }

    @Test
    void storesAndReadsObjects() {
        var blobs = new ca.secondlife.infra.BlobStore(s3, "secondlife");
        blobs.put("t/a.txt", "hello".getBytes(), "text/plain");
        assertThat(new String(blobs.get("t/a.txt"))).isEqualTo("hello");
        assertThat(blobs.list("t/")).containsExactly("t/a.txt");
        blobs.delete("t/a.txt");
        assertThat(blobs.list("t/")).isEmpty();
    }
}
