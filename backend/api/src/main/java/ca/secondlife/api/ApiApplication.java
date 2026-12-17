package ca.secondlife.api;

import ca.secondlife.app.AppConfig;
import ca.secondlife.app.MarketData;
import ca.secondlife.app.PublicSales;
import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.infra.BlobStore;
import ca.secondlife.infra.Cache;
import ca.secondlife.infra.InfraConfig;
import ca.secondlife.infra.LocalInfrastructure;
import ca.secondlife.store.Store;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.sqs.SqsClient;

@SpringBootApplication
@Import({InfraConfig.class, AppConfig.class})
public class ApiApplication {
    public static void main(String[] args) {
        SpringApplication.run(ApiApplication.class, args);
    }

    @Bean
    @org.springframework.core.annotation.Order(0)
    ApplicationRunner initialiseInfrastructure(@Value("${secondlife.init-infrastructure}") boolean enabled,
                                               DynamoDbClient dynamo, SqsClient sqs, S3Client s3) {
        return args -> {
            if (!enabled) {
                return;
            }
            for (int attempt = 1; ; attempt++) {
                try {
                    LocalInfrastructure.create(dynamo, sqs, s3);
                    return;
                } catch (RuntimeException e) {
                    if (attempt >= 30) {
                        throw e;
                    }
                    Thread.sleep(1000);
                }
            }
        };
    }

    /** Public sales are re-added on every start; conditional writes make that idempotent. */
    @Bean
    @org.springframework.core.annotation.Order(1)
    ApplicationRunner loadPublicSales(@Value("${secondlife.public-sales}") boolean enabled,
                                      @Value("${secondlife.data-dir}") String dataDir,
                                      ProductCatalog catalog, MarketData market) {
        return args -> {
            if (!enabled) {
                return;
            }
            var sales = new PublicSales(catalog).load(java.nio.file.Path.of(dataDir, "market", "gcsurplus.json"));
            long added = sales.stream().filter(market::add).count();
            org.slf4j.LoggerFactory.getLogger(ApiApplication.class)
                    .info("public sales: {} matched to products, {} newly stored", sales.size(), added);
        };
    }

    /** Ready means the database works; a cache outage degrades performance only. */
    @Bean
    HealthIndicator dependencies(Store store, Cache cache, BlobStore blobs) {
        return () -> {
            boolean database = store.ping();
            return (database ? Health.up() : Health.down())
                    .withDetail("database", database)
                    .withDetail("cache", cache.ping())
                    .withDetail("objectStorage", blobs.ping())
                    .build();
        };
    }
}
