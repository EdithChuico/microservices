import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { Producto } from '../models/producto.model.js';
import 'dotenv/config';
import { internalHeaders } from '../security.js';

@Injectable()
export class ProductoClienteService {
    private readonly url = process.env.PRODUCTOS_URL ?? process.env.URL;

    async consultar(codigo: number): Promise<Producto> {
        const respuesta = await fetch(`${this.url}/${codigo}`, {
            signal: AbortSignal.timeout(5000),
            headers: internalHeaders(),
        }).catch(() => {
            throw new ServiceUnavailableException('Servicio de productos no disponible');
        });

        if (respuesta.status === 404) {
            throw new NotFoundException('Producto no encontrado');
        }
        if (!respuesta.ok) {
            throw new ServiceUnavailableException('No se pudo consultar el producto');
        }

        const producto = await respuesta.json().catch(() => {
            throw new ServiceUnavailableException('Respuesta inválida del servicio de productos');
        }) as Producto | null;
        if (producto?.codigo !== codigo || !Number.isFinite(producto.precio) || producto.precio < 0) {
            throw new ServiceUnavailableException('Respuesta inválida del servicio de productos');
        }
        return producto;
    }
}
