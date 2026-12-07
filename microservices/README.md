# Mercado Verde

Mercado Verde es un sistema de ventas para supermercado basado en microservicios. Desde la aplicación se consultan el catálogo y las existencias, se gestionan los datos de clientes y se registran facturas con sus productos, cantidades y totales.

Los **cajeros** registran y actualizan clientes, productos y facturas. El **administrador** gestiona las cuentas de cajeros y puede eliminar clientes, productos y facturas. Ambos roles pueden consultar estos registros.

El API Gateway recibe las solicitudes de la aplicación y las dirige al servicio correspondiente. Valida el JWT de la sesión, comprueba los permisos y utiliza un JWT interno al comunicarse con los servicios. El sistema aplica limitación de solicitudes, registro de eventos de seguridad, encabezados HTTP de protección, políticas CORS y validación de datos.

## Componentes

| Componente | Responsabilidad | Tecnologías y almacenamiento |
| --- | --- | --- |
| [API Gateway](api-gateway/README.md) | Inicio de sesión, cuentas de cajeros y enrutamiento hacia los servicios | Java 17, Spring Boot, Spring Cloud Gateway WebFlux y PostgreSQL para las cuentas |
| [Cliente](servicio-cliente/README.md) | Datos de contacto de los clientes | TypeScript, Bun, Fastify, Sequelize y PostgreSQL |
| [Producto](servicio-producto/README.md) | Catálogo, precios y existencias | Python, FastAPI, SQLAlchemy y SQLite |
| [Factura](servicio-factura/README.md) | Facturas, detalles de venta y cálculo de importes | TypeScript, Node.js, NestJS, Prisma y MongoDB |
| [Aplicación web](frontend/README.md) | Interfaz de caja y administración | JavaScript, React, Vite y Nginx |

## Ejecución local con Docker Compose

En Windows, abre Docker Desktop y ejecuta los siguientes comandos desde la carpeta `microservices` con PowerShell 7. El script genera las claves JWT y una contraseña inicial para el administrador cuando todavía no existe el archivo `.env`.

```powershell
if (-not (Test-Path .env)) { .\configurar-seguridad.ps1 }
$env:ENVIRONMENT = 'development'
docker compose up -d --build
docker compose ps
```

Abre la [aplicación web](http://127.0.0.1:8080) e inicia sesión con los valores de `ADMIN_USERNAME` y `ADMIN_PASSWORD` de tu `.env`. Desde la sección **Cajeros** se pueden crear las cuentas que operan la caja.

Para consultar los registros del Gateway o detener los contenedores, utiliza los siguientes comandos.

```powershell
docker compose logs --tail 50 api-gateway
docker compose stop
```

## Documentación de las APIs

El [Swagger UI del API Gateway](http://127.0.0.1:3000/swagger-ui.html) permite elegir entre las cuatro APIs en el selector **Select a definition**. Los microservicios también ofrecen Swagger UI de forma individual a través del Gateway.

| API | Swagger UI | OpenAPI JSON |
| --- | --- | --- |
| API Gateway | [Swagger](http://127.0.0.1:3000/swagger-ui.html) | [`/v3/api-docs`](http://127.0.0.1:3000/v3/api-docs) |
| Cliente | [Swagger](http://127.0.0.1:3000/clientes/doc) | [`/docs/cliente/json`](http://127.0.0.1:3000/docs/cliente/json) |
| Producto | [Swagger](http://127.0.0.1:3000/productos/doc) | [`/docs/producto/openapi.json`](http://127.0.0.1:3000/docs/producto/openapi.json) |
| Factura | [Swagger](http://127.0.0.1:3000/facturas/doc) | [`/docs/factura/openapi.json`](http://127.0.0.1:3000/docs/factura/openapi.json) |

Las especificaciones son públicas en el entorno local. Para probar una operación protegida, envía `username` y `password` en JSON a `POST /api/auth/login`. Usa el campo `token` de la respuesta en **Authorize** de Swagger UI o como **Bearer Token** en Postman.

## Variables locales

El archivo [`.env.example`](.env.example) sirve como referencia de configuración. Conserva las credenciales reales en tu entorno local. Git excluye `.env` y sus variantes, como `.env.local`, en todos los componentes. Las plantillas `.env.example` pueden versionarse con valores de ejemplo.
