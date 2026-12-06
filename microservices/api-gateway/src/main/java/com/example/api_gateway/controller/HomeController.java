package com.example.api_gateway.controller;

import io.swagger.v3.oas.annotations.Operation;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HomeController {
    public record Rutas(String clientes, String productos, String factura) {}
    public record EstadoGateway(String aplicacion, String mensaje, String version, Rutas servicios) {}

    @GetMapping("/")
    @Operation(summary = "Consultar el Gateway", description = "Devuelve la versión y las rutas base de los microservicios.",
        tags = "Gateway")
    public EstadoGateway inicio() {
        return new EstadoGateway(
            "Api GATEWAY Microservicios Factura",
            "Funcionando Correctamente",
            "1.0.0",
            new Rutas("/api/clientes", "/api/productos", "/api/facturas")
        );
    }
}
