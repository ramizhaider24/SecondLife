package ca.secondlife.api;

import static org.assertj.core.api.Assertions.assertThat;

import ca.secondlife.Json;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.utility.DockerImageName;
import tools.jackson.databind.JsonNode;

/** The HTTP contract against real emulators. No worker or analytics service runs here. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ApiIT {
    static final GenericContainer<?> DYNAMO = container("amazon/dynamodb-local@sha256:6ada631ec7aa5fc83446855eb17233e3dad184fec47477e8140c6c569cfe0c86", 8000);
    static final GenericContainer<?> MQ = container("softwaremill/elasticmq-native@sha256:e4580ab9ad1bd5cd37b4ba04911bc5ccc8cd2d9ab4de56ece65acee71c24e05c", 9324);
    static final GenericContainer<?> S3 = container("chrislusf/seaweedfs@sha256:f26673b1a6c7545d8b68f70513ebe07b71d2c5d1173357039e5b679bcb5ea168", 8333)
            .withCommand("server", "-s3", "-dir=/data");
    static final GenericContainer<?> CACHE = container("valkey/valkey:8-alpine@sha256:bed06242130285d540e3ab29a3a4128b72a05aeef0753d89320d5c1bd9a3998f", 6379);

    @SuppressWarnings("resource")
    private static GenericContainer<?> container(String image, int port) {
        return new GenericContainer<>(DockerImageName.parse(image)).withExposedPorts(port)
                .waitingFor(Wait.forListeningPort());
    }

    private static String url(GenericContainer<?> c) {
        return "http://" + c.getHost() + ":" + c.getFirstMappedPort();
    }

    @DynamicPropertySource
    static void emulators(DynamicPropertyRegistry registry) {
        for (var c : java.util.List.of(DYNAMO, MQ, S3, CACHE)) {
            c.start();
        }
        registry.add("secondlife.dynamo-endpoint", () -> url(DYNAMO));
        registry.add("secondlife.sqs-endpoint", () -> url(MQ));
        registry.add("secondlife.s3-endpoint", () -> url(S3));
        registry.add("secondlife.cache-host", CACHE::getHost);
        registry.add("secondlife.cache-port", CACHE::getFirstMappedPort);
        registry.add("secondlife.analytics-url", () -> "http://127.0.0.1:1");
        registry.add("secondlife.data-dir", () -> "../../data");
        registry.add("secondlife.init-infrastructure", () -> "true");
    }

    @LocalServerPort
    int port;

    private final HttpClient http = HttpClient.newHttpClient();
    private static final String RTX = "gpu-nvidia-geforce-rtx-3080-10gb";

    private HttpResponse<String> send(String method, String path, String body) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path))
                .header("Content-Type", "application/json")
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(body))
                .build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode ok(String method, String path, String body) throws Exception {
        var response = send(method, path, body);
        assertThat(response.statusCode()).as("%s %s: %s", method, path, response.body()).isBetween(200, 299);
        return response.body().isBlank() ? Json.MAPPER.createObjectNode() : Json.MAPPER.readTree(response.body());
    }

    @Test
    void catalogSeedAnalysisAndUserDataRoundTrip() throws Exception {
        assertThat(ok("GET", "/products?query=3080&limit=5", null).get("total").asInt()).isPositive();
        assertThat(ok("POST", "/demo/seed", null).get("added").asInt()).isPositive();
        assertThat(ok("POST", "/listings/parse", "{\"title\":\"RTX 3080 10GB\",\"text\":\"asking $400\"}")
                .get("matches").get(0).get("productId").asString()).isEqualTo(RTX);

        String analysis = "{\"productId\":\"" + RTX + "\",\"askingPrice\":400,\"dataset\":\"DEMO\"}";
        JsonNode accepted = ok("POST", "/analyses", analysis);
        assertThat(ok("GET", "/jobs/" + accepted.get("jobId").asString(), null).get("status").asString())
                .isEqualTo("PENDING");

        ok("GET", "/compare?ids=" + RTX + "&dataset=DEMO", null);
        ok("GET", "/builder/parts", null);
        assertThat(send("POST", "/compatibility", "{\"parts\":[]}").statusCode()).isEqualTo(400);
        assertThat(ok("POST", "/compatibility", "{\"parts\":[{\"id\":\"" + RTX + "\",\"category\":\"GPU\",\"name\":\"card\"}]}")
                .get("state").asString()).isEqualTo("UNKNOWN");
        var history = ok("GET", "/products/" + RTX + "/history?dataset=DEMO", null);
        assertThat(history.get("forecastUnavailable").asString()).contains("unavailable");

        ok("POST", "/watchlist", "{\"productId\":\"" + RTX + "\",\"targetPriceCad\":300,\"dataset\":\"DEMO\"}");
        ok("POST", "/portfolio", "{\"productId\":\"" + RTX + "\",\"purchasePriceCad\":500,\"dataset\":\"DEMO\"}");
        assertThat(ok("GET", "/portfolio", null).size()).isEqualTo(1);
        assertThat(ok("GET", "/data/export", null).toString()).contains("ASSET#", "WATCH#");
        assertThat(ok("GET", "/ops/summary", null).get("services").get("database").asBoolean()).isTrue();

        assertThat(send("DELETE", "/data", null).statusCode()).isEqualTo(400);
        ok("DELETE", "/data?confirm=DELETE", null);
        assertThat(ok("GET", "/portfolio", null).size()).isZero();
    }

    @Test
    void errorsAreProblemDocuments() throws Exception {
        assertThat(send("POST", "/analyses", "{nope").statusCode()).isEqualTo(400);
        assertThat(send("POST", "/analyses", "{\"productId\":\"" + RTX + "\",\"askingPrice\":-1}").statusCode())
                .isEqualTo(400);
        var missing = send("GET", "/reports/nope", null);
        assertThat(missing.statusCode()).isEqualTo(404);
        assertThat(missing.headers().firstValue("content-type")).hasValueSatisfying(t -> assertThat(t).contains("problem+json"));
    }
}
