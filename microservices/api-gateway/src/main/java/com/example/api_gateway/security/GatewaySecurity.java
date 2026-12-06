package com.example.api_gateway.security;

import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.web.server.SecurityWebFiltersOrder;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.ReactiveJwtDecoder;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.server.SecurityWebFilterChain;
import org.springframework.security.web.server.context.NoOpServerSecurityContextRepository;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.reactive.UrlBasedCorsConfigurationSource;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

@Configuration
public class GatewaySecurity {
    private static final String[] BUSINESS = {"/api/clientes/**", "/api/productos/**", "/api/facturas/**"};
    private static final String[] DELETABLE = {"/api/clientes/*", "/api/productos/*", "/api/facturas/*"};

    @Bean
    ReactiveJwtDecoder webDecoder(Tokens tokens) {
        return tokens.webDecoder();
    }

    @Bean
    SecurityWebFilterChain security(ServerHttpSecurity http, ReactiveJwtDecoder decoder, Accounts accounts,
                                  SecurityTraffic traffic,
                                  @Value("${CORS_ORIGINS:http://localhost:5173,http://127.0.0.1:5173}") String origins) {
        var cors = new CorsConfiguration();
        cors.setAllowedOrigins(Arrays.stream(origins.split(",")).map(String::strip).filter(origin -> !origin.isEmpty()).toList());
        if (cors.getAllowedOrigins().contains("*")) throw new IllegalArgumentException("CORS_ORIGINS debe declarar orígenes exactos");
        cors.setAllowedMethods(List.of("GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cors.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        cors.setExposedHeaders(List.of("Retry-After", "X-Request-ID"));
        cors.setMaxAge(600L);
        var corsSource = new UrlBasedCorsConfigurationSource();
        corsSource.registerCorsConfiguration("/api/**", cors);

        return http
            .securityContextRepository(NoOpServerSecurityContextRepository.getInstance())
            .csrf(ServerHttpSecurity.CsrfSpec::disable)
            .cors(config -> config.configurationSource(corsSource))
            .authorizeExchange(auth -> auth
                .pathMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
                .pathMatchers(HttpMethod.GET, "/api/auth/me").authenticated()
                .pathMatchers(HttpMethod.POST, "/api/auth/logout").authenticated()
                .pathMatchers("/api/usuarios/**").hasAuthority(Accounts.ADMIN)
                .pathMatchers(HttpMethod.GET, BUSINESS).hasAnyAuthority(Accounts.ADMIN, Accounts.CASHIER)
                .pathMatchers(HttpMethod.HEAD, BUSINESS).hasAnyAuthority(Accounts.ADMIN, Accounts.CASHIER)
                .pathMatchers(HttpMethod.DELETE, "/api/facturas/*/detalles/*").hasAuthority(Accounts.CASHIER)
                .pathMatchers(HttpMethod.DELETE, DELETABLE).hasAuthority(Accounts.ADMIN)
                .pathMatchers(HttpMethod.POST, BUSINESS).hasAuthority(Accounts.CASHIER)
                .pathMatchers(HttpMethod.PATCH, BUSINESS).hasAuthority(Accounts.CASHIER)
                .pathMatchers(HttpMethod.PUT, BUSINESS).hasAuthority(Accounts.CASHIER)
                .pathMatchers("/api/**").denyAll()
                .anyExchange().permitAll())
            .oauth2ResourceServer(oauth -> oauth.jwt(jwt -> jwt
                .jwtDecoder(decoder)
                .jwtAuthenticationConverter(token -> authenticate(token, accounts))))
            .addFilterAfter(traffic::limit, SecurityWebFiltersOrder.CORS)
            .addFilterBefore((exchange, chain) -> exchange.getPrincipal()
                .filter(JwtAuthenticationToken.class::isInstance)
                .cast(JwtAuthenticationToken.class)
                .doOnNext(auth -> exchange.getAttributes().put(SecurityTraffic.ACTOR, auth.getName()))
                .then(Mono.defer(() -> chain.filter(exchange))), SecurityWebFiltersOrder.AUTHORIZATION)
            .build();
    }

    private Mono<JwtAuthenticationToken> authenticate(Jwt token, Accounts accounts) {
        return Mono.fromCallable(() -> {
            UUID id;
            try {
                id = UUID.fromString(token.getSubject());
            } catch (IllegalArgumentException error) {
                throw new InvalidBearerTokenException("Identidad JWT inválida");
            }
            var account = accounts.find(id);
            Number version = token.getClaim("ver");
            if (account == null || account.version() != version.intValue() || !account.role().equals(token.getClaimAsString("role"))) {
                throw new InvalidBearerTokenException("Sesión no vigente");
            }
            return new JwtAuthenticationToken(token, List.of(new SimpleGrantedAuthority(account.role())), account.username());
        }).subscribeOn(Schedulers.boundedElastic());
    }

    @Bean
    GlobalFilter forwardInternalToken(Tokens tokens) {
        return (exchange, chain) -> exchange.getPrincipal()
            .ofType(JwtAuthenticationToken.class)
            .map(auth -> exchange.mutate()
                .request(request -> request.headers(headers -> headers.setBearerAuth(tokens.forService(auth.getToken()))))
                .build())
            .defaultIfEmpty(exchange)
            .flatMap(chain::filter);
    }
}
