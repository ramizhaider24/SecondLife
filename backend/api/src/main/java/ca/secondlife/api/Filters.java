package ca.secondlife.api;

import ca.secondlife.infra.Cache;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.time.Duration;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

public final class Filters {
    private Filters() {
    }

    static void problem(HttpServletResponse response, int status, String detail) throws IOException {
        response.setStatus(status);
        response.setContentType("application/problem+json");
        response.getWriter().write("{\"status\":" + status + ",\"detail\":\"" + detail + "\"}");
    }

    @Component
    @Order(1)
    static class Correlation extends OncePerRequestFilter {
        private static final Pattern SAFE = Pattern.compile("[A-Za-z0-9._-]{1,64}");

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws ServletException, IOException {
            String incoming = request.getHeader("X-Correlation-Id");
            String id = incoming != null && SAFE.matcher(incoming).matches() ? incoming : UUID.randomUUID().toString();
            MDC.put("correlationId", id);
            response.setHeader("X-Correlation-Id", id);
            response.setHeader("X-Content-Type-Options", "nosniff");
            try {
                chain.doFilter(request, response);
            } finally {
                MDC.remove("correlationId");
            }
        }
    }

    /**
     * The service has no login, so it only answers requests addressed to a local host name (defeats
     * DNS rebinding) and refuses writes originating from other web pages (defeats CSRF).
     */
    @Component
    @Order(2)
    static class LocalOnly extends OncePerRequestFilter {
        private final Set<String> hosts;

        LocalOnly(@Value("${secondlife.allowed-hosts}") String hosts) {
            this.hosts = Set.of(hosts.split(","));
        }

        boolean allowedOrigin(String origin) {
            if (origin == null || origin.startsWith("chrome-extension://")) {
                return true;
            }
            try {
                String host = URI.create(origin).getHost();
                return host != null && hosts.contains(host);
            } catch (IllegalArgumentException e) {
                return false;
            }
        }

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws ServletException, IOException {
            if (!hosts.contains(request.getServerName())) {
                problem(response, 421, "unrecognised host name");
                return;
            }
            boolean read = request.getMethod().equals("GET") || request.getMethod().equals("HEAD");
            if (!read && !allowedOrigin(request.getHeader("Origin"))) {
                problem(response, 403, "cross-origin writes are not allowed");
                return;
            }
            chain.doFilter(request, response);
        }
    }

    /** Fixed one-minute window shared through the cache; allows traffic if the cache is down. */
    @Component
    @Order(3)
    static class RateLimit extends OncePerRequestFilter {
        private final Cache cache;
        private final int limit;

        RateLimit(Cache cache, @Value("${secondlife.rate-limit-per-minute}") int limit) {
            this.cache = cache;
            this.limit = limit;
        }

        @Override
        protected boolean shouldNotFilter(HttpServletRequest request) {
            return !request.getRequestURI().startsWith("/api/") || request.getMethod().equals("GET");
        }

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws ServletException, IOException {
            long window = System.currentTimeMillis() / 60_000;
            long count = cache.increment("rate:" + request.getRemoteAddr() + ":" + window, Duration.ofMinutes(2));
            if (count > limit) {
                response.setHeader("Retry-After", "60");
                problem(response, 429, "rate limit exceeded");
                return;
            }
            chain.doFilter(request, response);
        }
    }
}
