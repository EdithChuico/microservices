package com.example.api_gateway;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.gateway.route.RouteLocator;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import reactor.core.publisher.Mono;

@SpringBootTest
class ApiGatewayApplicationTests {

	@Autowired
	private RouteLocator routeLocator;

	@Test
	void contextLoads() {
	}

	@ParameterizedTest
	@CsvSource({"/api/productos,/api/", "/api/productos/,/api/", "/api/productos/7,/api/7"})
	void reenviaProductosALaRutaDelServicio(String rutaPublica, String rutaInterna) {
		var ruta = routeLocator.getRoutes()
				.filter(candidate -> candidate.getId().equals("servicio-producto"))
				.blockFirst(Duration.ofSeconds(5));
		assertThat(ruta).isNotNull();
		var solicitud = MockServerWebExchange.from(MockServerHttpRequest.get(rutaPublica).build());
		assertThat(Mono.from(ruta.getPredicate().apply(solicitud)).block(Duration.ofSeconds(5))).isTrue();
		ruta.getFilters().getFirst().filter(solicitud, exchange -> {
			assertThat(exchange.getRequest().getPath().value()).isEqualTo(rutaInterna);
			return Mono.empty();
		}).block(Duration.ofSeconds(5));
	}
}
