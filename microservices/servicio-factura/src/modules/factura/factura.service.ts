import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { db } from '../../prisma/db.js';
import type { Models } from '../../prisma/contract.d.js';
import type { Factura } from '../../models/factura.model.js';
import type { DetalleFactura } from '../../models/detalle-factura-model.js';
import { ProductoClienteService } from '../../services/producto-cliente.service.js';
import { ClienteService } from '../../services/cliente.service.js';

const FACTURA_FIELDS = ['codigo', 'fecha', 'cod_cliente', 'descuento', 'detalles'];
const DETALLE_FIELDS = ['codigo', 'cod_producto', 'cantidad', 'subtotal'];
const MAX_DETALLES = 100;

function validarObjeto(data: unknown, permitidos: readonly string[]) {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
        throw new BadRequestException('Envía un objeto JSON');
    }
    if (Object.keys(data).some(campo => !permitidos.includes(campo))) {
        throw new BadRequestException('El cuerpo contiene campos que no están permitidos');
    }
}

function validarEntero(valor: number, campo: string) {
    if (!Number.isInteger(valor) || valor < 1 || valor > 2147483647) {
        throw new BadRequestException(`${campo} debe ser un entero positivo válido`);
    }
}

function validarImporte(valor: number, campo: string) {
    if (!Number.isFinite(valor) || valor < 0) {
        throw new BadRequestException(`${campo} debe ser un número finito mayor o igual a cero`);
    }
}

function redondear(valor: number) {
    const centavos = Math.round(valor * 100);
    if (!Number.isFinite(centavos)) {
        throw new BadRequestException('El importe excede el rango permitido');
    }
    return centavos / 100;
}

function calcularImportes(detalles: readonly DetalleFactura[], descuento: number) {
    const total = redondear(detalles.reduce((suma, detalle) => suma + detalle.subtotal, 0));
    const iva = redondear(total * 0.15);
    const total_a_pagar = redondear(total + iva - descuento);
    if (total_a_pagar < 0) throw new BadRequestException('El descuento no puede superar el importe de la factura');
    return { total, iva, total_a_pagar };
}

function leerFecha(valor: string) {
    const fecha = new Date(typeof valor === 'string' ? valor : '');
    const calendario = typeof valor === 'string' ? valor.slice(0, 10) : '';
    const dia = new Date(calendario);
    if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(valor)
        || !Number.isFinite(fecha.getTime()) || !Number.isFinite(dia.getTime()) || dia.toISOString().slice(0, 10) !== calendario) {
        throw new BadRequestException('Fecha inválida');
    }
    return fecha;
}

@Injectable()
export class FacturaService {
    constructor(
        private readonly productoClienteService: ProductoClienteService,
        private readonly clienteService: ClienteService,
    ) { }

    async crear(data: Factura) {
        validarObjeto(data, FACTURA_FIELDS);
        const codigo = await this.verificarCodigoDisponible(data.codigo);
        const fecha = leerFecha(data.fecha);
        const descuento = data.descuento === undefined ? 0 : data.descuento;
        validarImporte(descuento, 'descuento');
        await this.clienteService.verificarCliente(data.cod_cliente);
        const detalles = await this.prepararDetalles(data.detalles === undefined ? [] : data.detalles);

        return db.orm.Factura.create({
            codigo,
            cod_cliente: data.cod_cliente,
            fecha,
            descuento,
            detalles,
            ...calcularImportes(detalles, descuento),
        });
    }

    async listar() {
        return db.orm.Factura.all();
    }

    async consultar(codigo: string) {
        const factura = await db.orm.Factura.where({ codigo }).first();
        if (!factura) {
            throw new NotFoundException('Factura no encontrada');
        }
        return factura;
    }

    async actualizar(codigo: string, data: Partial<Factura>) {
        validarObjeto(data, FACTURA_FIELDS);
        const factura = await this.consultar(codigo);
        const cambios: Partial<Models.unbound_Factura> = {};

        if (data.codigo !== undefined && data.codigo !== codigo) {
            cambios.codigo = await this.verificarCodigoDisponible(data.codigo);
        }
        if (data.fecha !== undefined) {
            cambios.fecha = leerFecha(data.fecha);
        }
        if (data.cod_cliente !== undefined && data.cod_cliente !== factura.cod_cliente) {
            await this.clienteService.verificarCliente(data.cod_cliente);
            cambios.cod_cliente = data.cod_cliente;
        }
        if (data.detalles !== undefined) {
            cambios.detalles = await this.prepararDetalles(data.detalles);
        }
        if (data.descuento !== undefined) {
            validarImporte(data.descuento, 'descuento');
            cambios.descuento = data.descuento;
        }
        if (cambios.detalles !== undefined || cambios.descuento !== undefined) {
            Object.assign(cambios, calcularImportes(
                cambios.detalles ?? factura.detalles ?? [],
                cambios.descuento ?? factura.descuento ?? 0,
            ));
        }

        return Object.keys(cambios).length ? this.guardarCambios(factura, cambios) : factura;
    }

    async eliminar(codigo: string) {
        const factura = await db.orm.Factura.where({ codigo }).delete();
        if (!factura) {
            throw new NotFoundException('Factura no encontrada');
        }
        return { mensaje: 'Factura eliminada correctamente' };
    }

    async agregarDetalle(codigo: string, data: DetalleFactura) {
        validarObjeto(data, DETALLE_FIELDS);
        const factura = await this.consultar(codigo);
        const detalles = factura.detalles ?? [];
        if (detalles.length >= MAX_DETALLES) throw new BadRequestException('Se permiten hasta 100 detalles por factura');
        if (detalles.some((detalle) => detalle.codigo === data.codigo)) {
            throw new ConflictException('Código de detalle ya existente');
        }

        const detalle = await this.prepararDetalle(data);
        return this.guardarDetalles(factura, [...detalles, detalle]);
    }

    async actualizarDetalle(codigoFactura: string, codigoDetalle: number, data: Partial<DetalleFactura>) {
        validarObjeto(data, ['cod_producto', 'cantidad']);
        const factura = await this.consultar(codigoFactura);
        const detalles = [...(factura.detalles ?? [])];
        const index = detalles.findIndex((detalle) => detalle.codigo === codigoDetalle);
        if (index === -1) {
            throw new NotFoundException(`Detalle con código ${codigoDetalle} no encontrado en la factura`);
        }
        if (data.cantidad === undefined && data.cod_producto === undefined) {
            throw new BadRequestException('Envía un campo para actualizar el detalle');
        }

        const actual = detalles[index];
        const cantidad = data.cantidad === undefined ? actual.cantidad : data.cantidad;
        const cod_producto = data.cod_producto === undefined ? actual.cod_producto : data.cod_producto;
        validarEntero(cantidad, 'cantidad');
        validarEntero(cod_producto, 'cod_producto');

        const producto = await this.productoClienteService.consultar(cod_producto);
        const subtotal = producto.precio * cantidad;

        detalles[index] = { ...actual, cantidad, cod_producto, subtotal: redondear(subtotal) };
        return this.guardarDetalles(factura, detalles);
    }

    async eliminarDetalle(codigoFactura: string, codigoDetalle: number) {
        const factura = await this.consultar(codigoFactura);
        const anteriores = factura.detalles ?? [];
        const detalles = anteriores.filter((detalle) => detalle.codigo !== codigoDetalle);
        if (detalles.length === anteriores.length) {
            throw new NotFoundException(`Detalle con código ${codigoDetalle} no encontrado en la factura`);
        }

        return this.guardarDetalles(factura, detalles);
    }

    private async verificarCodigoDisponible(codigo: string) {
        const limpio = typeof codigo === 'string' ? codigo.trim() : '';
        if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,59}$/.test(limpio)) {
            throw new BadRequestException('El código debe tener de 1 a 60 letras, números, guiones o guiones bajos');
        }
        if (await db.orm.Factura.where({ codigo: limpio }).first()) {
            throw new ConflictException('Código de factura ya existente');
        }
        return limpio;
    }

    private async prepararDetalles(detalles: DetalleFactura[]) {
        if (!Array.isArray(detalles) || detalles.length > MAX_DETALLES) {
            throw new BadRequestException('detalles debe ser un arreglo de hasta 100 registros');
        }
        const codigos = new Set<number>();
        const preparados: DetalleFactura[] = [];
        for (const detalle of detalles) {
            validarObjeto(detalle, DETALLE_FIELDS);
            if (codigos.has(detalle.codigo)) {
                throw new ConflictException('Código de detalle ya existente');
            }
            preparados.push(await this.prepararDetalle(detalle));
            codigos.add(detalle.codigo);
        }
        return preparados;
    }

    private async prepararDetalle(data: DetalleFactura): Promise<DetalleFactura> {
        const { codigo, cod_producto, cantidad, subtotal } = data;
        validarEntero(codigo, 'código de detalle');
        validarEntero(cod_producto, 'cod_producto');
        validarEntero(cantidad, 'cantidad');
        if (subtotal !== undefined) {
            validarImporte(subtotal, 'subtotal');
        }
        const producto = await this.productoClienteService.consultar(cod_producto);
        return { codigo, cod_producto, cantidad, subtotal: redondear(producto.precio * cantidad) };
    }

    private guardarDetalles(factura: Models.unbound_Factura, detalles: DetalleFactura[]) {
        return this.guardarCambios(factura, {
            detalles,
            ...calcularImportes(detalles, factura.descuento ?? 0),
        });
    }

    private async guardarCambios(factura: Models.unbound_Factura, cambios: Partial<Models.unbound_Factura>) {
        // Los importes se calculan sobre los detalles y el descuento de esta lectura.
        const actualizada = await db.orm.Factura.where({
            codigo: factura.codigo,
            detalles: factura.detalles ?? null,
            descuento: factura.descuento ?? null,
        }).update(cambios);

        if (!actualizada) {
            await this.consultar(factura.codigo);
            throw new ConflictException('La factura cambió durante la operación. Vuelve a intentarlo');
        }
        return actualizada;
    }
}
