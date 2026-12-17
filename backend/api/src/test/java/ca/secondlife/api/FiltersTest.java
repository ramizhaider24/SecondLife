package ca.secondlife.api;

import static org.assertj.core.api.Assertions.assertThat;

import ca.secondlife.infra.InMemoryCache;
import java.time.Clock;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class FiltersTest {
    private final Filters.LocalOnly localOnly = new Filters.LocalOnly("localhost,127.0.0.1");

    private static MockHttpServletRequest request(String method, String host, String origin) {
        var request = new MockHttpServletRequest(method, "/api/v1/demo/seed");
        request.setServerName(host);
        if (origin != null) {
            request.addHeader("Origin", origin);
        }
        return request;
    }

    @ParameterizedTest
    @CsvSource(nullValues = "-", value = {
            "GET,  localhost,    -,                              200",
            "POST, 127.0.0.1,    http://localhost:8088,          200",
            "POST, localhost,    chrome-extension://abcdefgh,    200",
            "POST, localhost,    https://evil.example,           403",
            "POST, localhost,    null,                           403",
            "POST, localhost,    http://localhost.evil.example,  403",
            "GET,  evil.example, -,                              421",
    })
    void onlyLocalHostsAndOrigins(String method, String host, String origin, int status) throws Exception {
        var response = new MockHttpServletResponse();
        localOnly.doFilter(request(method, host, origin), response, new MockFilterChain());
        assertThat(response.getStatus()).isEqualTo(status);
    }

    @Test
    void writesAreRateLimitedButReadsAreNot() throws Exception {
        var limit = new Filters.RateLimit(new InMemoryCache(Clock.systemUTC()), 2);
        int[] statuses = new int[3];
        for (int i = 0; i < 3; i++) {
            var response = new MockHttpServletResponse();
            limit.doFilter(request("POST", "localhost", null), response, new MockFilterChain());
            statuses[i] = response.getStatus();
        }
        assertThat(statuses).containsExactly(200, 200, 429);
        var read = new MockHttpServletResponse();
        limit.doFilter(request("GET", "localhost", null), read, new MockFilterChain());
        assertThat(read.getStatus()).isEqualTo(200);
    }

    @Test
    void unsafeCorrelationIdsAreReplaced() throws Exception {
        var request = request("GET", "localhost", null);
        request.addHeader("X-Correlation-Id", "a\nforged log line");
        var response = new MockHttpServletResponse();
        new Filters.Correlation().doFilter(request, response, new MockFilterChain());
        assertThat(response.getHeader("X-Correlation-Id")).matches("[A-Za-z0-9-]{36}");
    }
}
