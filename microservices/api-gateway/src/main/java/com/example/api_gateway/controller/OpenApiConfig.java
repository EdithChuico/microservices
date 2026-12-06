package com.example.api_gateway.controller;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import org.springframework.cloud.gateway.route.RouteLocator;
import org.springframework.cloud.gateway.route.builder.RouteLocatorBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class OpenApiConfig {
    @Bean
    OpenAPI gatewayOpenApi() {
        return new OpenAPI()
            .info(new Info().title("Mercado Verde · Gateway").version("1.0.0")
                .description("Autenticación, administración de cajeros y acceso a los microservicios. "
                    + "Obtén un JWT en POST /api/auth/login y úsalo en Authorize."))
            .addServersItem(new Server().url("/"))
            .components(new Components().addSecuritySchemes("JWT", new SecurityScheme()
                .type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT")));
    }

    @Bean
    RouteLocator notFoundRoute(RouteLocatorBuilder builder) {
        return builder.routes()
            .route("not-found", route -> route.order(Integer.MAX_VALUE)
                .predicate(exchange -> !exchange.getRequest().getPath().pathWithinApplication()
                    .value().startsWith("/swagger-ui/"))
                .uri("forward:/not-found"))
            .build();
    }
}
