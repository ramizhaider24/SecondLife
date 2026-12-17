package ca.secondlife.app;

import ca.secondlife.Json;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/** HTTP client for the Python analysis service. Failures surface as retryable exceptions. */
public class AnalyticsClient {
    public static class Unavailable extends RuntimeException {
        public Unavailable(String message) {
            super(message);
        }
    }

    private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(3)).build();
    private final String base;

    public AnalyticsClient(String base) {
        this.base = base;
    }

    public JsonNode post(String path, Object body) {
        return send(HttpRequest.newBuilder(URI.create(base + path)).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(Json.write(body))));
    }

    public JsonNode upload(String path, byte[] image, String contentType) {
        return send(HttpRequest.newBuilder(URI.create(base + path + "?id=" + UUID.randomUUID()))
                .header("Content-Type", contentType).POST(HttpRequest.BodyPublishers.ofByteArray(image)));
    }

    private JsonNode send(HttpRequest.Builder request) {
        try {
            HttpResponse<String> response = http.send(request.timeout(Duration.ofSeconds(40)).build(),
                    HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 400 || response.statusCode() == 422) {
                throw new IllegalArgumentException("analysis service rejected the input");
            }
            if (response.statusCode() != 200) {
                throw new Unavailable("analysis service returned " + response.statusCode());
            }
            return Json.MAPPER.readTree(response.body());
        } catch (IOException e) {
            throw new Unavailable("analysis service is unreachable");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new Unavailable("interrupted");
        }
    }
}
