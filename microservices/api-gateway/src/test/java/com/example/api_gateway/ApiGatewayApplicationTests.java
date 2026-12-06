package com.example.api_gateway;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.api_gateway.security.Accounts;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.time.Duration;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.gateway.route.RouteLocator;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.reactive.server.WebTestClient;
import reactor.core.publisher.Mono;

@SpringBootTest
class ApiGatewayApplicationTests {
	private static final KeyPair KEYS = keys();

	@DynamicPropertySource
	static void configureKeys(DynamicPropertyRegistry registry) {
		registry.add("JWT_PUBLIC_KEY", () -> Base64.getEncoder().encodeToString(KEYS.getPublic().getEncoded()));
		registry.add("JWT_PRIVATE_KEY", () -> Base64.getEncoder().encodeToString(KEYS.getPrivate().getEncoded()));
	}

	private static KeyPair keys() {
		try {
			var rsa = KeyPairGenerator.getInstance("RSA");
			rsa.initialize(2048);
			return rsa.generateKeyPair();
		} catch (java.security.GeneralSecurityException error) {
			throw new IllegalStateException(error);
		}
	}

	@MockitoBean
	private Accounts accounts;

	@Autowired
	private ApplicationContext context;

	@Autowired
	private RouteLocator routeLocator;

	@Test
	void contextLoads() {
	}

	@Test
	void protegeLaApiYAplicaEncabezadosEnUnaRespuestaDenegada() {
		WebTestClient.bindToApplicationContext(context).build().get().uri("/api/productos")
			.exchange().expectStatus().isUnauthorized()
			.expectHeader().valueEquals("X-Content-Type-Options", "nosniff")
			.expectHeader().valueEquals("X-Frame-Options", "DENY")
			.expectHeader().exists("Content-Security-Policy");
	}

	@Test
	void aceptaElOrigenLocalYRechazaOtrosOrigenes() {
		var client = WebTestClient.bindToApplicationContext(context).build();
		client.options().uri("http://127.0.0.1:3000/api/productos")
			.header("Origin", "http://localhost:5173").header("Access-Control-Request-Method", "GET")
			.exchange().expectStatus().isOk()
			.expectHeader().valueEquals("Access-Control-Allow-Origin", "http://localhost:5173");
		client.options().uri("http://127.0.0.1:3000/api/productos")
			.header("Origin", "https://ejemplo.invalid").header("Access-Control-Request-Method", "GET")
			.exchange().expectStatus().isForbidden().expectHeader().doesNotExist("Access-Control-Allow-Origin");
	}

	@ParameterizedTest
	@ValueSource(strings = {"/api/productos", "/api/productos/7"})
	void reenviaProductosALaMismaRutaDelServicio(String rutaPublica) {
		var ruta = routeLocator.getRoutes()
				.filter(candidate -> candidate.getId().equals("servicio-producto"))
				.blockFirst(Duration.ofSeconds(5));
		assertThat(ruta).isNotNull();
		var solicitud = MockServerWebExchange.from(MockServerHttpRequest.get(rutaPublica).build());
		assertThat(Mono.from(ruta.getPredicate().apply(solicitud)).block(Duration.ofSeconds(5))).isTrue();
		assertThat(ruta.getUri().getPath()).isEmpty();
		assertThat(ruta.getFilters()).isEmpty();
	}
}
