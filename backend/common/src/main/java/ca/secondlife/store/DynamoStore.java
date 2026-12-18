package ca.secondlife.store;

import ca.secondlife.Json;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;
import software.amazon.awssdk.services.dynamodb.model.QueryRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanRequest;
import tools.jackson.core.type.TypeReference;

public final class DynamoStore implements Store {
    private final DynamoDbClient client;
    private final String table;

    public DynamoStore(DynamoDbClient client, String table) {
        this.client = client;
        this.table = table;
    }

    @Override
    public Optional<Item> get(String pk, String sk) {
        var response = client.getItem(b -> b.tableName(table).consistentRead(true).key(key(pk, sk)));
        return response.hasItem() && !response.item().isEmpty()
                ? Optional.of(fromAttributes(response.item())) : Optional.empty();
    }

    @Override
    public void put(Item item) {
        client.putItem(b -> b.tableName(table).item(toAttributes(item)));
    }

    @Override
    public boolean putIfAbsent(Item item) {
        return conditional(PutItemRequest.builder().tableName(table).item(toAttributes(item))
                .conditionExpression("attribute_not_exists(pk)").build());
    }

    @Override
    public boolean replace(Item item) {
        return conditional(PutItemRequest.builder().tableName(table).item(toAttributes(item))
                .conditionExpression("#v = :expected")
                .expressionAttributeNames(Map.of("#v", "version"))
                .expressionAttributeValues(Map.of(":expected", number(item.version() - 1))).build());
    }

    private boolean conditional(PutItemRequest request) {
        try {
            client.putItem(request);
            return true;
        } catch (ConditionalCheckFailedException e) {
            return false;
        }
    }

    @Override
    public void delete(String pk, String sk) {
        client.deleteItem(b -> b.tableName(table).key(key(pk, sk)));
    }

    @Override
    public Page query(String pk, String skPrefix, int limit, String cursor, boolean newestFirst) {
        Map<String, AttributeValue> values = new HashMap<>();
        values.put(":pk", text(pk));
        String condition = "pk = :pk";
        if (!skPrefix.isEmpty()) {
            condition += " AND begins_with(sk, :sk)";
            values.put(":sk", text(skPrefix));
        }
        return run(QueryRequest.builder().tableName(table).keyConditionExpression(condition)
                .expressionAttributeValues(values), limit, cursor, newestFirst);
    }

    @Override
    public Page queryIndex(String gsi1pk, int limit, String cursor, boolean newestFirst) {
        return run(QueryRequest.builder().tableName(table).indexName("gsi1").keyConditionExpression("gsi1pk = :pk")
                .expressionAttributeValues(Map.of(":pk", text(gsi1pk))), limit, cursor, newestFirst);
    }

    private Page run(QueryRequest.Builder request, int limit, String cursor, boolean newestFirst) {
        request.limit(limit).scanIndexForward(!newestFirst);
        if (cursor != null) {
            request.exclusiveStartKey(decode(cursor));
        }
        var response = client.query(request.build());
        List<Item> items = response.items().stream().map(DynamoStore::fromAttributes).toList();
        String next = response.hasLastEvaluatedKey() && !response.lastEvaluatedKey().isEmpty()
                ? encode(response.lastEvaluatedKey()) : null;
        return new Page(items, next);
    }

    @Override
    public List<Item> scan() {
        List<Item> out = new ArrayList<>();
        client.scanPaginator(ScanRequest.builder().tableName(table).build()).items()
                .forEach(i -> out.add(fromAttributes(i)));
        return out;
    }

    @Override
    public int deleteAll() {
        int count = 0;
        Map<String, AttributeValue> start = null;
        do {
            // Keys only and small pages: a full scan of a large table exhausted DynamoDB Local's heap.
            var request = ScanRequest.builder().tableName(table).projectionExpression("pk, sk").limit(200);
            if (start != null) {
                request.exclusiveStartKey(start);
            }
            var page = client.scan(request.build());
            for (var item : page.items()) {
                client.deleteItem(b -> b.tableName(table).key(Map.of("pk", item.get("pk"), "sk", item.get("sk"))));
                count++;
            }
            start = page.hasLastEvaluatedKey() && !page.lastEvaluatedKey().isEmpty() ? page.lastEvaluatedKey() : null;
        } while (start != null);
        return count;
    }

    @Override
    public boolean ping() {
        try {
            client.describeTable(b -> b.tableName(table));
            return true;
        } catch (SdkException e) {
            return false;
        }
    }

    private static String encode(Map<String, AttributeValue> key) {
        Map<String, String> plain = new HashMap<>();
        key.forEach((k, v) -> plain.put(k, v.s()));
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString(Json.write(plain).getBytes(StandardCharsets.UTF_8));
    }

    private static Map<String, AttributeValue> decode(String cursor) {
        try {
            Map<String, String> plain = Json.MAPPER.readValue(Base64.getUrlDecoder().decode(cursor),
                    new TypeReference<Map<String, String>>() { });
            Map<String, AttributeValue> key = new HashMap<>();
            plain.forEach((k, v) -> key.put(k, text(v)));
            return key;
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("invalid cursor");
        }
    }

    private static Map<String, AttributeValue> key(String pk, String sk) {
        return Map.of("pk", text(pk), "sk", text(sk));
    }

    private static AttributeValue text(String value) {
        return AttributeValue.fromS(value);
    }

    private static AttributeValue number(long value) {
        return AttributeValue.fromN(Long.toString(value));
    }

    private static Map<String, AttributeValue> toAttributes(Item item) {
        Map<String, AttributeValue> out = new HashMap<>(key(item.pk(), item.sk()));
        out.put("data", text(item.data()));
        out.put("version", number(item.version()));
        if (item.gsi1pk() != null) {
            out.put("gsi1pk", text(item.gsi1pk()));
            out.put("gsi1sk", text(item.gsi1sk()));
        }
        if (item.expiresAt() != null) {
            out.put("expiresAt", number(item.expiresAt().getEpochSecond()));
        }
        return out;
    }

    private static Item fromAttributes(Map<String, AttributeValue> a) {
        return new Item(a.get("pk").s(), a.get("sk").s(),
                a.containsKey("gsi1pk") ? a.get("gsi1pk").s() : null,
                a.containsKey("gsi1sk") ? a.get("gsi1sk").s() : null,
                a.get("data").s(), Long.parseLong(a.get("version").n()),
                a.containsKey("expiresAt") ? Instant.ofEpochSecond(Long.parseLong(a.get("expiresAt").n())) : null);
    }
}
