import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { FacturaService } from '../src/modules/factura/factura.service.js';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';

vi.mock('../src/prisma/db.js', () => ({ db: {} }));

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;
  const actualizarDetalle = vi.fn();

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(FacturaService)
      .useValue({ actualizarDetalle })
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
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
      .send({ cantidad: 2 })
      .expect(200)
      .expect({ codigo: 'F-1' });
    expect(actualizarDetalle).toHaveBeenCalledWith('F-1', 7, { cantidad: 2 });
  });

  afterEach(async () => {
    await app.close();
  });
});
