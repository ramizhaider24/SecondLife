package ca.secondlife.infra;

import ca.secondlife.Fx;
import ca.secondlife.analysis.Analyzer;
import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.job.JobQueue;
import ca.secondlife.job.JobService;
import ca.secondlife.job.SqsJobQueue;
import ca.secondlife.store.DynamoStore;
import ca.secondlife.store.Repository;
import ca.secondlife.store.Store;
import io.micrometer.core.instrument.MeterRegistry;
import java.net.URI;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.awscore.client.builder.AwsClientBuilder;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.sqs.SqsClient;

/** Wiring shared by the API and the worker. Endpoints always point at local emulators. */
@Configuration(proxyBeanMethods = false)
public class InfraConfig {

    /** Local emulators accept any credentials; real AWS credentials are never read. */
    private static <B extends AwsClientBuilder<B, C>, C> C local(B builder, String endpoint) {
        return builder.endpointOverride(URI.create(endpoint)).region(Region.CA_CENTRAL_1)
                .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create("local", "local")))
                .overrideConfiguration(o -> o.apiCallTimeout(Duration.ofSeconds(30)))
                .build();
    }

    @Bean
    DynamoDbClient dynamoDbClient(@Value("${secondlife.dynamo-endpoint}") String endpoint) {
        return local(DynamoDbClient.builder(), endpoint);
    }

    @Bean
    SqsClient sqsClient(@Value("${secondlife.sqs-endpoint}") String endpoint) {
        return local(SqsClient.builder(), endpoint);
    }

    @Bean
    S3Client s3Client(@Value("${secondlife.s3-endpoint}") String endpoint) {
        return local(S3Client.builder().forcePathStyle(true), endpoint);
    }

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }

    @Bean
    Store store(DynamoDbClient dynamo) {
        return new DynamoStore(dynamo, "secondlife");
    }

    @Bean
    Repository repository(Store store) {
        return new Repository(store);
    }

    @Bean
    Cache cache(@Value("${secondlife.cache-host}") String host, @Value("${secondlife.cache-port}") int port,
                MeterRegistry metrics) {
        return new ValkeyCache(host, port, metrics);
    }

    @Bean
    BlobStore blobStore(S3Client s3) {
        return new BlobStore(s3, "secondlife");
    }

    @Bean
    JobQueue jobsQueue(SqsClient sqs) {
        return new SqsJobQueue(sqs, "secondlife-jobs", "secondlife-jobs-dlq");
    }

    @Bean
    JobQueue imagesQueue(SqsClient sqs) {
        return new SqsJobQueue(sqs, "secondlife-images", "secondlife-images-dlq");
    }

    @Bean
    JobService jobService(Store store, JobQueue jobsQueue, JobQueue imagesQueue, Clock clock) {
        return new JobService(store, jobsQueue, imagesQueue, clock);
    }

    @Bean
    ProductCatalog productCatalog(@Value("${secondlife.data-dir}") String dataDir) {
        long start = System.nanoTime();
        ProductCatalog catalog = ProductCatalog.load(Path.of(dataDir, "catalog", "products.json"));
        org.slf4j.LoggerFactory.getLogger(InfraConfig.class).info("catalog: {} products loaded in {} ms",
                catalog.all().size(), (System.nanoTime() - start) / 1_000_000);
        return catalog;
    }

    @Bean
    Fx fx(@Value("${secondlife.data-dir}") String dataDir) {
        return Fx.load(Path.of(dataDir, "reference", "fx.json"));
    }

    @Bean
    Analyzer analyzer(ProductCatalog catalog, Fx fx, Clock clock) {
        return new Analyzer(catalog, fx, clock);
    }
}
