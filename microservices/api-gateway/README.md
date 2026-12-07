# API Gateway

Punto de entrada de Mercado Verde. Procesa el inicio de sesión y la administración de cajeros, aplica los permisos de cada rol y dirige las solicitudes a Cliente, Producto y Factura.

- **Tecnologías.** Java 17, Spring Boot, Spring Cloud Gateway WebFlux y Spring Security.
- **Base de datos.** PostgreSQL para las cuentas de usuario.
- **Documentación.** [Swagger UI](http://127.0.0.1:3000/swagger-ui.html) con Springdoc OpenAPI.

Consulta el [README principal](../README.md) para levantar el sistema con Docker Compose.
