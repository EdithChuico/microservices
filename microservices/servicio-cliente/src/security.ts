import type { FastifyInstance } from "fastify";
import { importSPKI, jwtVerify } from "jose";

export async function protectClients(app: FastifyInstance) {
    const encoded = process.env.JWT_PUBLIC_KEY;
    if (!encoded) throw new Error("Falta JWT_PUBLIC_KEY");
    const key = await importSPKI(`-----BEGIN PUBLIC KEY-----\n${encoded}\n-----END PUBLIC KEY-----`, "RS256");

    app.addHook("onRequest", async (request, response) => {
        const token = request.headers.authorization?.match(/^Bearer ([^\s]+)$/i)?.[1];
        const result = token && await jwtVerify(token, key, {
            algorithms: ["RS256"],
            issuer: "mercado-verde",
            audience: "mercado-servicios",
            requiredClaims: ["sub", "exp", "iat", "role"],
            maxTokenAge: "30s",
        }).catch(() => null);
        if (!result) {
            return response.header("WWW-Authenticate", "Bearer").code(401).send({ mensaje: "Se requiere un token interno válido." });
        }
        const role = result.payload.role;
        const required = request.method === "DELETE" ? "ADMINISTRADOR" : "USUARIO";
        const read = request.method === "GET" || request.method === "HEAD";
        if (read ? role !== "ADMINISTRADOR" && role !== "USUARIO" : role !== required) {
            return response.code(403).send({ mensaje: "Operación no permitida para este rol." });
        }
    });
}
