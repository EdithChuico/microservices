import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    ParseIntPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
    ActualizarDetalleDocumentado,
    ActualizarFacturaDocumentada,
    CrearFacturaDocumentada,
    DetalleDocumentado,
    ErrorFacturaDocumentado,
    FacturaEliminadaDocumentada,
    FacturaGuardadaDocumentada,
} from './factura.docs.js';
import { FacturaService } from './factura.service.js';
import type { Factura } from '../../models/factura.model.js';
import type { DetalleFactura } from '../../models/detalle-factura-model.js';

@Controller('facturas')
@ApiTags('Facturas')
@ApiBearerAuth('JWT')
@ApiResponse({ status: 401, description: 'JWT ausente o inválido.' })
@ApiResponse({ status: 403, description: 'Rol sin permiso.' })
export class FacturaController {
    constructor(private readonly facturaService: FacturaService) { }

    @Post()
    @ApiOperation({ summary: 'Registrar factura', description: 'Rol USUARIO. El servidor calcula el total a partir de los detalles.' })
    @ApiBody({ type: CrearFacturaDocumentada })
    @ApiCreatedResponse({ type: FacturaGuardadaDocumentada })
    @ApiResponse({ status: 400, description: 'Datos de la factura inválidos.', type: ErrorFacturaDocumentado })
    @ApiResponse({ status: 404, description: 'Cliente o producto no encontrado.', type: ErrorFacturaDocumentado })
    @ApiResponse({ status: 409, description: 'Código de factura o de detalle duplicado.', type: ErrorFacturaDocumentado })
    @ApiResponse({ status: 503, description: 'Servicio de clientes o productos no disponible.', type: ErrorFacturaDocumentado })
    crear(@Body() data: Factura) {
        return this.facturaService.crear(data);
    }

    @Get()
    @ApiOperation({ summary: 'Listar facturas', description: 'Roles ADMINISTRADOR y USUARIO.' })
    @ApiOkResponse({ type: FacturaGuardadaDocumentada, isArray: true })
    listar() {
        return this.facturaService.listar();
    }

    @Get(':codigo')
    @ApiOperation({ summary: 'Consultar factura', description: 'Roles ADMINISTRADOR y USUARIO.' })
    @ApiOkResponse({ type: FacturaGuardadaDocumentada })
    @ApiResponse({ status: 404, description: 'Factura no encontrada.', type: ErrorFacturaDocumentado })
    consultar(@Param('codigo') codigo: string) {
        return this.facturaService.consultar(codigo);
    }

    @Patch(':codigo')
    @ApiOperation({ summary: 'Actualizar factura', description: 'Rol USUARIO.' })
    @ApiBody({ type: ActualizarFacturaDocumentada })
    @ApiOkResponse({ type: FacturaGuardadaDocumentada })
    @ApiResponse({ status: 400, description: 'Datos de la factura inválidos.', type: ErrorFacturaDocumentado })
    @ApiResponse({ status: 404, description: 'Factura, cliente o producto no encontrado.', type: ErrorFacturaDocumentado })
    @ApiResponse({ status: 409, description: 'Código duplicado o cambio simultáneo.', type: ErrorFacturaDocumentado })
    @ApiResponse({ status: 503, description: 'Servicio de clientes o productos no disponible.', type: ErrorFacturaDocumentado })
    actualizar(@Param('codigo') codigo: string, @Body() data: Partial<Factura>) {
        return this.facturaService.actualizar(codigo, data);
    }

    @Delete(':codigo')
    @ApiOperation({ summary: 'Eliminar factura', description: 'Rol ADMINISTRADOR.' })
    @ApiOkResponse({ type: FacturaEliminadaDocumentada, description: 'Confirmación de eliminación.' })
    @ApiResponse({ status: 404, description: 'Factura no encontrada.', type: ErrorFacturaDocumentado })
    eliminar(@Param('codigo') codigo: string) {
        return this.facturaService.eliminar(codigo);
    }

    @Post(':codigo/detalles')
    @ApiOperation({ summary: 'Agregar detalle de factura', description: 'Rol USUARIO.' })
    @ApiBody({ type: DetalleDocumentado })
    @ApiCreatedResponse({ type: FacturaGuardadaDocumentada })
    @ApiResponse({ status: 400, description: 'Detalle inválido o límite de detalles alcanzado.', type: ErrorFacturaDocumentado })
    @ApiResponse({ status: 404, description: 'Factura o producto no encontrado.', type: ErrorFacturaDocumentado })
    @ApiResponse({ status: 409, description: 'Código de detalle duplicado o cambio simultáneo.', type: ErrorFacturaDocumentado })
    @ApiResponse({ status: 503, description: 'Servicio de productos no disponible.', type: ErrorFacturaDocumentado })
    agregarDetalle(
        @Param('codigo') codigo: string, @Body() data: DetalleFactura) {
        return this.facturaService.agregarDetalle(codigo, data);
    }

    @Patch(':codigo/detalles/:codDetalle')
    @ApiOperation({ summary: 'Actualizar detalle de factura', description: 'Rol USUARIO.' })
    @ApiParam({ name: 'codDetalle', schema: { type: 'integer' }, description: 'Código del detalle.' })
    @ApiBody({ type: ActualizarDetalleDocumentado })
    @ApiOkResponse({ type: FacturaGuardadaDocumentada })
    @ApiResponse({ status: 400, description: 'Código o cambios del detalle inválidos.', type: ErrorFacturaDocumentado })
    @ApiResponse({ status: 404, description: 'Factura, detalle o producto no encontrado.', type: ErrorFacturaDocumentado })
    @ApiResponse({ status: 409, description: 'Cambio simultáneo en la factura.', type: ErrorFacturaDocumentado })
    @ApiResponse({ status: 503, description: 'Servicio de productos no disponible.', type: ErrorFacturaDocumentado })
    actualizarDetalle(
        @Param('codigo') codigo: string,
        @Param('codDetalle', ParseIntPipe) codDetalle: number,
        @Body() data: Partial<DetalleFactura>,
    ) {
        return this.facturaService.actualizarDetalle(codigo, codDetalle, data);
    }

    @Delete(':codigo/detalles/:codDetalle')
    @ApiOperation({ summary: 'Quitar detalle de factura', description: 'Rol USUARIO.' })
    @ApiParam({ name: 'codDetalle', schema: { type: 'integer' }, description: 'Código del detalle.' })
    @ApiOkResponse({ type: FacturaGuardadaDocumentada })
    @ApiResponse({ status: 400, description: 'Código inválido o descuento superior al nuevo importe.', type: ErrorFacturaDocumentado })
    @ApiResponse({ status: 404, description: 'Factura o detalle no encontrado.', type: ErrorFacturaDocumentado })
    @ApiResponse({ status: 409, description: 'Cambio simultáneo en la factura.', type: ErrorFacturaDocumentado })
    eliminarDetalle(
        @Param('codigo') codigo: string,
        @Param('codDetalle', ParseIntPipe) codDetalle: number,
    ) {
        return this.facturaService.eliminarDetalle(codigo, codDetalle);
    }
}
