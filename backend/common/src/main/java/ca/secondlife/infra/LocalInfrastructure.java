package ca.secondlife.infra;

import ca.secondlife.Json;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeDefinition;
import software.amazon.awssdk.services.dynamodb.model.BillingMode;
import software.amazon.awssdk.services.dynamodb.model.GlobalSecondaryIndex;
import software.amazon.awssdk.services.dynamodb.model.KeySchemaElement;
import software.amazon.awssdk.services.dynamodb.model.KeyType;
import software.amazon.awssdk.services.dynamodb.model.ProjectionType;
import software.amazon.awssdk.services.dynamodb.model.ResourceInUseException;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.sqs.SqsClient;
import software.amazon.awssdk.services.sqs.model.QueueAttributeName;
import tools.jackson.databind.JsonNode;

/**
 * Creates the local table, queues and bucket described in infra-tables.json (the same file OpenTofu
 * reads). Safe to run repeatedly. Intended for local emulators only.
 */
public final class LocalInfrastructure {
    private LocalInfrastructure() {
    }

    private static JsonNode definition() {
        try (var in = LocalInfrastructure.class.getResourceAsStream("/infra-tables.json")) {
            return Json.MAPPER.readTree(in.readAllBytes());
        } catch (java.io.IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    }

    public static void create(DynamoDbClient dynamo, SqsClient sqs, S3Client s3) {
        JsonNode definition = definition();
        for (JsonNode table : definition.get("tables")) {
            createTable(dynamo, table);
        }
        for (JsonNode queue : definition.get("queues")) {
            String dead = queue.get("deadLetter").asString();
            String deadUrl = sqs.createQueue(b -> b.queueName(dead)).queueUrl();
            String arn = sqs.getQueueAttributes(b -> b.queueUrl(deadUrl).attributeNames(QueueAttributeName.QUEUE_ARN))
                    .attributes().get(QueueAttributeName.QUEUE_ARN);
            String redrive = Json.write(Map.of("deadLetterTargetArn", arn,
                    "maxReceiveCount", queue.get("maxReceiveCount").asInt()));
            String name = queue.get("name").asString();
            String url = sqs.createQueue(b -> b.queueName(name)).queueUrl();
            sqs.setQueueAttributes(b -> b.queueUrl(url).attributes(Map.of(
                    QueueAttributeName.VISIBILITY_TIMEOUT, queue.get("visibilityTimeoutSeconds").asString(),
                    QueueAttributeName.REDRIVE_POLICY, redrive)));
        }
        for (JsonNode bucket : definition.get("buckets")) {
            try {
                s3.createBucket(b -> b.bucket(bucket.asString()));
            } catch (S3Exception e) {
                if (e.statusCode() != 409) {
                    throw e;
                }
            }
        }
    }

    private static void createTable(DynamoDbClient dynamo, JsonNode table) {
        List<AttributeDefinition> attributes = new ArrayList<>();
        table.get("attributes").properties().forEach(a -> attributes.add(AttributeDefinition.builder()
                .attributeName(a.getKey()).attributeType(a.getValue().asString()).build()));
        List<GlobalSecondaryIndex> indexes = new ArrayList<>();
        for (JsonNode index : table.get("globalSecondaryIndexes")) {
            indexes.add(GlobalSecondaryIndex.builder().indexName(index.get("name").asString())
                    .keySchema(schema(index)).projection(p -> p.projectionType(ProjectionType.ALL)).build());
        }
        try {
            dynamo.createTable(b -> b.tableName(table.get("name").asString()).attributeDefinitions(attributes)
                    .keySchema(schema(table)).globalSecondaryIndexes(indexes).billingMode(BillingMode.PAY_PER_REQUEST));
        } catch (ResourceInUseException alreadyExists) {
            return;
        }
        dynamo.waiter().waitUntilTableExists(b -> b.tableName(table.get("name").asString()));
    }

    private static List<KeySchemaElement> schema(JsonNode node) {
        return List.of(
                KeySchemaElement.builder().attributeName(node.get("hashKey").asString()).keyType(KeyType.HASH).build(),
                KeySchemaElement.builder().attributeName(node.get("rangeKey").asString()).keyType(KeyType.RANGE).build());
    }
}
