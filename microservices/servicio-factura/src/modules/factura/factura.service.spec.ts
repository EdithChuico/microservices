import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { FacturaService } from './factura.service.js';
import { ProductoClienteService } from '../../services/producto-cliente.service.js';
import { ClienteService } from '../../services/cliente.service.js';

const { where } = vi.hoisted(() => ({ where: vi.fn() }));
vi.mock('../../prisma/db.js', () => ({
  db: { orm: { Factura: { where } } },
}));

describe('FacturaService', () => {
  let service: FacturaService;
  const buscar = vi.fn();
  const guardar = vi.fn();
  const consultarProducto = vi.fn();
  const factura = {
    codigo: 'F-1',
    descuento: 0,
    detalles: [{ codigo: 7, cod_producto: 3, cantidad: 1, subtotal: 10 }],
    total: 10,
    iva: 1.5,
    total_a_pagar: 11.5,
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    where.mockReturnValue({ first: buscar, update: guardar });
    buscar.mockResolvedValue(factura);
    guardar.mockImplementation(async (cambios) => ({ ...factura, ...cambios }));
    consultarProducto.mockResolvedValue({ codigo: 3, precio: 10 });
    const modulo = await Test.createTestingModule({
      providers: [
        FacturaService,
        { provide: ProductoClienteService, useValue: { consultar: consultarProducto } },
        { provide: ClienteService, useValue: { verificarCliente: vi.fn() } },
      ],
    }).compile();
    service = modulo.get(FacturaService);
  });

  it('devuelve la factura guardada con el importe recalculado al cambiar el descuento', async () => {
    await expect(service.actualizar('F-1', { descuento: 2 })).resolves.toMatchObject({
      descuento: 2,
      total_a_pagar: 9.5,
    });
    expect(guardar).toHaveBeenCalledWith({ descuento: 2, total: 10, iva: 1.5, total_a_pagar: 9.5 });
  });

  it('recalcula los importes al cambiar la cantidad de un detalle', async () => {
    await expect(service.actualizarDetalle('F-1', 7, { cantidad: 2 })).resolves.toMatchObject({
      detalles: [{ codigo: 7, cantidad: 2, subtotal: 20 }],
      total: 20,
      iva: 3,
      total_a_pagar: 23,
    });
  });

  it('rechaza un producto inexistente aunque se envíe un subtotal', async () => {
    consultarProducto.mockRejectedValueOnce(new NotFoundException());
    await expect(service.agregarDetalle('F-1', {
      codigo: 8,
      cod_producto: 99,
      cantidad: 1,
      subtotal: 10,
    })).rejects.toBeInstanceOf(NotFoundException);
    expect(guardar).not.toHaveBeenCalled();
  });

  it('evita sobreescribir una factura modificada después de la lectura', async () => {
    guardar.mockResolvedValueOnce(null);
    await expect(service.eliminarDetalle('F-1', 7)).rejects.toMatchObject({ status: 409 });
    expect(where).toHaveBeenCalledWith({ codigo: 'F-1', descuento: 0, detalles: factura.detalles });
  });
});
