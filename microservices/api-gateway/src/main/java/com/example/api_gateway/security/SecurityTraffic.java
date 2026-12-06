package com.example.api_gateway.security;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

@Component
@Order(-200)
public class SecurityTraffic implements WebFilter {
    static final String ACTOR = SecurityTraffic.class.getName() + ".actor";
    private static final Logger AUDIT = LoggerFactory.getLogger("mercado.security.audit");
    private static final int MAX_KEYS = 4096;
    private static final long WINDOW_SECONDS = 60;
    private static final Set<String> RESOURCES = Set.of("auth", "usuarios", "clientes", "productos", "facturas");
    private static final Set<String> SWAGGER_PAGES = Set.of(
        "/swagger-ui/index.html", "/clientes/doc", "/clientes/doc/",
        "/productos/doc", "/productos/doc/", "/facturas/doc", "/facturas/doc/");
    private final Map<String, Bucket> windows = new HashMap<>();
    private final int loginLimit;
    private final int apiLimit;
    private long lastCleanup;

    SecurityTraffic(@Value("${LOGIN_RATE_LIMIT:8}") int loginLimit, @Value("${API_RATE_LIMIT:120}") int apiLimit) {
        if (loginLimit < 1 || apiLimit < 1) throw new IllegalArgumentException("Los límites deben ser positivos");
        this.loginLimit = loginLimit;
        this.apiLimit = apiLimit;
    }

    private static class Bucket {
        final long expiry;
        int count;
        Bucket(long expiry) { this.expiry = expiry; }
    }

    private synchronized long retryAfter(String key, int limit) {
        long now = Instant.now().getEpochSecond();
        if (now > lastCleanup) {
            windows.values().removeIf(bucket -> bucket.expiry <= now);
            lastCleanup = now;
        }
        var bucket = windows.get(key);
        if (bucket == null) {
            if (windows.size() >= MAX_KEYS) return WINDOW_SECONDS;
            bucket = new Bucket(now + WINDOW_SECONDS);
            windows.put(key, bucket);
        }
        if (bucket.count >= limit) return bucket.expiry - now;
        bucket.count++;
        return 0;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        var request = exchange.getRequest();
        var response = exchange.getResponse();
        var path = request.getPath().pathWithinApplication().value();
        var requestId = UUID.randomUUID().toString();
        response.getHeaders().set("X-Request-ID", requestId);
        String contentPolicy = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'";
        if (SWAGGER_PAGES.contains(path)) {
            contentPolicy += "; script-src 'self'" + (path.startsWith("/productos/") ? " 'unsafe-inline'" : "")
                + "; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self';"
                + " font-src 'self' data:; form-action 'self'";
        }
        response.getHeaders().set("Content-Security-Policy", contentPolicy);
        response.getHeaders().set("X-Content-Type-Options", "nosniff");
        response.getHeaders().set("X-Frame-Options", "DENY");
        response.getHeaders().set("Referrer-Policy", "no-referrer");
        response.getHeaders().set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
        if (!path.startsWith("/api/")) return chain.filter(exchange);

        response.getHeaders().setCacheControl("no-store");
        var method = request.getMethod();
        var address = request.getRemoteAddress();
        String ip = address == null || address.getAddress() == null ? "desconocida" : address.getAddress().getHostAddress();
        boolean login = method == HttpMethod.POST && path.equals("/api/auth/login");
        var segments = path.split("/");
        String resource = segments.length > 2 && RESOURCES.contains(segments[2]) ? segments[2] : "desconocido";
        String target = segments.length > 3 && !resource.equals("auth") && segments[3].matches("[A-Za-z0-9_-]{1,60}")
            ? segments[3] : "-";
        response.beforeCommit(() -> {
            int status = response.getStatusCode() == null ? 200 : response.getStatusCode().value();
            boolean write = method == HttpMethod.POST || method == HttpMethod.PATCH
                || method == HttpMethod.PUT || method == HttpMethod.DELETE;
            if (write || status == 401 || status == 403 || status == 429) {
                var actor = exchange.getAttributeOrDefault(ACTOR, "anonimo");
                AUDIT.info("evento={} metodo={} recurso={} objetivo={} estado={} actor={} ip={} solicitud={}",
                    login ? "login" : path.equals("/api/auth/logout") ? "logout" : "api",
                    method, resource, target, status, actor, ip, requestId);
            }
            return Mono.empty();
        });

        return chain.filter(exchange);
    }

    Mono<Void> limit(ServerWebExchange exchange, WebFilterChain chain) {
        var request = exchange.getRequest();
        var response = exchange.getResponse();
        var path = request.getPath().pathWithinApplication().value();
        if (path.startsWith("/api/") && request.getMethod() != HttpMethod.OPTIONS) {
            var address = request.getRemoteAddress();
            String ip = address == null || address.getAddress() == null ? "desconocida" : address.getAddress().getHostAddress();
            boolean login = request.getMethod() == HttpMethod.POST && path.equals("/api/auth/login");
            long wait = retryAfter((login ? "login:" : "api:") + ip, login ? loginLimit : apiLimit);
            if (wait > 0) {
                response.setStatusCode(HttpStatus.TOO_MANY_REQUESTS);
                response.getHeaders().set("Retry-After", Long.toString(wait));
                response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
                byte[] body = "{\"mensaje\":\"Demasiadas solicitudes. Espera antes de volver a intentar.\"}"
                    .getBytes(StandardCharsets.UTF_8);
                return response.writeWith(Mono.just(response.bufferFactory().wrap(body)));
            }
            if (request.getHeaders().getContentLength() > 128 * 1024) {
                response.setStatusCode(HttpStatus.CONTENT_TOO_LARGE);
                return response.setComplete();
            }
        }
        return chain.filter(exchange);
    }
}
