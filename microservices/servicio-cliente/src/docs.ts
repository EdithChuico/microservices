import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import type { FastifyInstance } from "fastify";

const fields = {
    nombre: { type: "string", minLength: 2, maxLength: 80, example: "Ana Torres" },
    correo: { type: "string", format: "email", maxLength: 254, example: "ana@example.com" },
    direccion: { type: "string", minLength: 3, maxLength: 150, example: "Avenida Central" },
    telefono: { type: "string", pattern: "^[0-9]{10}$", example: "0991234567" },
};
const customer = {
    type: "object",
    properties: {
        ...fields,
        codigo: { type: "integer", example: 1 },
        correo: { ...fields.correo, nullable: true },
        direccion: { ...fields.direccion, nullable: true },
        telefono: { ...fields.telefono, nullable: true },
    },
};
const message = { type: "object", properties: { mensaje: { type: "string" } } };
const params = {
    type: "object",
    required: ["id"],
    properties: { id: { type: "integer", minimum: 1, maximum: 2147483647 } },
};

const summaries: Record<string, string> = {
    list: "Listar clientes",
    GET: "Consultar cliente",
    POST: "Registrar cliente",
    PATCH: "Actualizar cliente",
    PUT: "Actualizar cliente",
    DELETE: "Eliminar cliente",
};

export async function documentClients(app: FastifyInstance) {
    await app.register(swagger, {
        openapi: {
            info: {
                title: "Mercado Verde · Clientes",
                version: "1.0.0",
                description: "Para probar las operaciones, abre Swagger desde el Gateway y autoriza con el JWT devuelto por POST / api / auth / login.",
            },
            servers: [{ url: "/" }],
            components: { securitySchemes: { JWT: { type: "http", scheme: "bearer", bearerFormat: "JWT" } } },
        },
        transform({ schema, url, route }) {
            if (!["/api/clientes", "/api/clientes/:id"].includes(url)) {
                return { schema: { ...schema, hide: true }, url };
            }

            const methods = Array.isArray(route.method) ? route.method : [route.method];
            const item = url.endsWith("/:id");
            const post = methods.includes("POST");
            const write = post || methods.includes("PATCH") || methods.includes("PUT");
            const remove = methods.includes("DELETE");
            const list = !item && !post;
            return {
                url,
                schema: {
                    ...schema,
                    tags: ["Clientes"],
                    summary: summaries[list ? "list" : (methods[0] ?? "GET")],
                    description: write ? "Rol USUARIO." : remove ? "Rol ADMINISTRADOR." : "Roles ADMINISTRADOR y USUARIO.",
                    security: [{ JWT: [] }],
                    ...(item ? { params } : {}),
                    ...(write ? {
                        body: {
                            type: "object", properties: fields, additionalProperties: false,
                            ...(post ? { required: ["nombre"] } : { minProperties: 1 }),
                        },
                    } : {}),
                    response: {
                        [post ? 201 : 200]: remove ? message : list ? { type: "array", items: customer } : customer,
                        ...(write || item ? { 400: { ...message, description: "Solicitud inválida." } } : {}),
                        401: { description: "JWT ausente o inválido." },
                        403: { description: "Rol sin permiso." },
                        ...(item ? { 404: { ...message, description: "Cliente no encontrado." } } : {}),
                        ...(write ? { 409: { ...message, description: "Correo registrado." } } : {}),
                    },
                },
            };
        },
    });

    for (const path of ["/doc", "/docs", "/clientes/doc"]) {
        await app.register(async (docs) => {
            await docs.register(swaggerUi, {
                routePrefix: path,
                theme: { title: "Mercado Verde · Clientes" },
                uiConfig: { persistAuthorization: false },
            });
            docs.get(`${path}/openapi.json`, { schema: { hide: true } }, () => docs.swagger());
        });
    }
}
