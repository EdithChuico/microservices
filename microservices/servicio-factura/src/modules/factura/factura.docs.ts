import { ApiProperty, ApiPropertyOptional, OmitType, PartialType, PickType } from '@nestjs/swagger';

export class DetalleDocumentado {
    @ApiProperty({ type: 'integer', example: 1, minimum: 1 })
    codigo: number;

    @ApiProperty({ type: 'integer', example: 2, minimum: 1 })
    cod_producto: number;

    @ApiProperty({ type: 'integer', example: 3, minimum: 1 })
    cantidad: number;

    @ApiPropertyOptional({ minimum: 0, description: 'El importe definitivo se calcula con el precio del producto.' })
    subtotal?: number;
}

export class CrearFacturaDocumentada {
    @ApiProperty({ example: 'MV-001', pattern: '^[A-Za-z0-9][A-Za-z0-9_-]{0,59}$' })
    codigo: string;

    @ApiProperty({ example: '2026-11-30T15:00:00.000Z', format: 'date-time' })
    fecha: string;

    @ApiProperty({ type: 'integer', example: 1, minimum: 1 })
    cod_cliente: number;

    @ApiPropertyOptional({ example: 0, minimum: 0 })
    descuento?: number;

    @ApiPropertyOptional({ type: () => DetalleDocumentado, isArray: true, maxItems: 100 })
    detalles?: DetalleDocumentado[];
}

export class ActualizarFacturaDocumentada extends PartialType(CrearFacturaDocumentada) {}

export class ActualizarDetalleDocumentado extends PartialType(
    PickType(DetalleDocumentado, ['cod_producto', 'cantidad'] as const),
) {}

export class DetalleGuardadoDocumentado extends OmitType(DetalleDocumentado, ['subtotal'] as const) {
    @ApiProperty({ example: 5 })
    subtotal: number;
}

export class FacturaGuardadaDocumentada extends OmitType(CrearFacturaDocumentada, ['detalles', 'descuento'] as const) {
    @ApiProperty({ example: 5 })
    total: number;

    @ApiProperty({ example: 0 })
    descuento: number;

    @ApiProperty({ example: 0.75 })
    iva: number;

    @ApiProperty({ example: 5.75 })
    total_a_pagar: number;

    @ApiProperty({ type: () => DetalleGuardadoDocumentado, isArray: true })
    detalles: DetalleGuardadoDocumentado[];
}

export class FacturaEliminadaDocumentada {
    @ApiProperty({ example: 'Factura eliminada correctamente' })
    mensaje: string;
}

export class ErrorFacturaDocumentado {
    @ApiProperty({ type: 'integer', example: 404 })
    statusCode: number;

    @ApiProperty({ example: 'Factura no encontrada' })
    message: string;

    @ApiProperty({ example: 'Not Found' })
    error: string;
}
