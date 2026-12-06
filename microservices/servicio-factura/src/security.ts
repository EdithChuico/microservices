import { AsyncLocalStorage } from 'node:async_hooks';
import type { INestApplication } from '@nestjs/common';
import type { RequestHandler } from 'express';
import { importSPKI, jwtVerify } from 'jose';

const requestToken = new AsyncLocalStorage<string>();

export function internalHeaders(): HeadersInit | undefined {
  const token = requestToken.getStore();
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

export async function protectInvoices(app: INestApplication, encoded = process.env.JWT_PUBLIC_KEY) {
  if (!encoded) throw new Error('Falta JWT_PUBLIC_KEY');
  const key = await importSPKI(`-----BEGIN PUBLIC KEY-----\n${encoded}\n-----END PUBLIC KEY-----`, 'RS256');

  const authorize: RequestHandler = async (request, response, next) => {
    const token = request.headers.authorization?.match(/^Bearer ([^\s]+)$/i)?.[1];
    const result = token && await jwtVerify(token, key, {
      algorithms: ['RS256'],
      issuer: 'mercado-verde',
      audience: 'mercado-servicios',
      maxTokenAge: '30s',
      requiredClaims: ['sub', 'exp', 'iat', 'role'],
    }).catch(() => null);
    if (!result) {
      response.set('WWW-Authenticate', 'Bearer').status(401).json({ mensaje: 'Se requiere un token interno válido.' });
      return;
    }

    const role = result.payload.role;
    const read = request.method === 'GET' || request.method === 'HEAD';
    const removeInvoice = request.method === 'DELETE' && /^\/[^/]+\/?$/.test(request.path);
    const required = removeInvoice ? 'ADMINISTRADOR' : 'USUARIO';
    if (read ? role !== 'ADMINISTRADOR' && role !== 'USUARIO' : role !== required) {
      response.status(403).json({ mensaje: 'Operación no permitida para este rol.' });
      return;
    }
    requestToken.run(token, next);
  };
  app.use('/api/facturas', authorize);
}
