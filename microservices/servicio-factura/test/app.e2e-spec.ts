import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { FacturaService } from '../src/modules/factura/factura.service.js';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { exportSPKI, generateKeyPair, SignJWT } from 'jose';
import { protectInvoices } from '../src/security.js';

vi.mock('../src/prisma/db.js', () => ({ db: {} }));

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;
  const actualizarDetalle = vi.fn();
  const keys = generateKeyPair('RS256', { extractable: true });

  async function token(role: string, audience = 'mercado-servicios') {
    return new SignJWT({ role })
      .setProtectedHeader({ alg: 'RS256' }).setSubject('usuario-de-prueba')
      .setIssuer('mercado-verde').setAudience(audience).setIssuedAt().setExpirationTime('30s')
      .sign((await keys).privateKey);
  }

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(FacturaService)
      .useValue({ actualizarDetalle })
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    const pem = await exportSPKI((await keys).publicKey);
    await protectInvoices(app, pem.split('\n').filter(line => !line.startsWith('-----')).join(''));
    await app.init();
  });

  it('/api (GET)', () => {
    return request(app.getHttpServer())
      .get('/api')
      .expect(200)
      .expect('Hello World!');
  });

  it('entrega el cuerpo de PATCH a la actualización del detalle', async () => {
    actualizarDetalle.mockResolvedValueOnce({ codigo: 'F-1' });
    await request(app.getHttpServer())
      .patch('/api/facturas/F-1/detalles/7')
      .set('Authorization', `Bearer ${await token('USUARIO')}`)
      .send({ cantidad: 2 })
      .expect(200)
      .expect({ codigo: 'F-1' });
    expect(actualizarDetalle).toHaveBeenCalledWith('F-1', 7, { cantidad: 2 });
  });

  it('rechaza solicitudes directas sin token o con un JWT de navegador', async () => {
    await request(app.getHttpServer()).get('/api/facturas').expect(401);
    await request(app.getHttpServer()).get('/api/facturas')
      .set('Authorization', `Bearer ${await token('USUARIO', 'mercado-web')}`).expect(401);
  });

  it('impide que un cajero elimine una factura', async () => {
    await request(app.getHttpServer()).delete('/api/facturas/F-1')
      .set('Authorization', `Bearer ${await token('USUARIO')}`).expect(403);
  });

  afterEach(async () => {
    await app.close();
  });
});
