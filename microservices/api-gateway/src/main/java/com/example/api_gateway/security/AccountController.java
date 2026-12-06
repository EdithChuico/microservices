package com.example.api_gateway.security;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

@RestController
@RequestMapping("/api")
public class AccountController {
    private static final Set<String> CREDENTIALS = Set.of("username", "password");
    private static final Set<String> USER_FIELDS = Set.of("username", "nombre", "password");
    private final Accounts accounts;
    private final Tokens tokens;

    AccountController(Accounts accounts, Tokens tokens) {
        this.accounts = accounts;
        this.tokens = tokens;
    }

    record Session(String token, long expiresIn, Accounts.UserView usuario) {}

    record LoginRequest(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String username,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED, format = "password") String password) {}
    record CashierCreate(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED, minLength = 3, maxLength = 32) String username,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED, maxLength = 80) String nombre,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED, minLength = 12, format = "password") String password) {}
    @Schema(minProperties = 1, additionalProperties = Schema.AdditionalPropertiesValue.FALSE)
    record CashierUpdate(
        @Schema(requiredMode = Schema.RequiredMode.NOT_REQUIRED, minLength = 3, maxLength = 32) String username,
        @Schema(requiredMode = Schema.RequiredMode.NOT_REQUIRED, maxLength = 80) String nombre,
        @Schema(requiredMode = Schema.RequiredMode.NOT_REQUIRED, minLength = 12, format = "password") String password) {}

    @PostMapping("/auth/login")
    @Operation(summary = "Iniciar sesión", tags = "Autenticación",
        description = "Acepta las credenciales de un administrador o cajero y devuelve un JWT.",
        requestBody = @io.swagger.v3.oas.annotations.parameters.RequestBody(required = true,
            content = @Content(schema = @Schema(implementation = LoginRequest.class))))
    @ApiResponse(responseCode = "200", description = "Sesión iniciada.", useReturnTypeSchema = true)
    @ApiResponse(responseCode = "400", description = "Cuerpo de solicitud inválido.", content = @Content)
    @ApiResponse(responseCode = "401", description = "Credenciales inválidas.", content = @Content)
    @ApiResponse(responseCode = "429", description = "Límite de solicitudes alcanzado.", content = @Content)
    Mono<Session> login(@RequestBody Map<String, Object> body, ServerWebExchange exchange) {
        validate(body, CREDENTIALS);
        return blocking(() -> {
            var account = accounts.login((String) body.get("username"), (String) body.get("password"));
            exchange.getAttributes().put(SecurityTraffic.ACTOR, account.username());
            return new Session(tokens.forWeb(account), Tokens.WEB_SECONDS, account.view());
        });
    }

    @GetMapping("/auth/me")
    @Operation(summary = "Consultar la sesión", tags = "Autenticación",
        description = "Devuelve el perfil de la cuenta autenticada.", security = @SecurityRequirement(name = "JWT"))
    @ApiResponse(responseCode = "200", description = "Perfil de la cuenta.", useReturnTypeSchema = true)
    @ApiResponse(responseCode = "401", description = "Sesión ausente, inválida o revocada.", content = @Content)
    Mono<Accounts.UserView> me(@AuthenticationPrincipal Jwt token) {
        return blocking(() -> {
            var account = accounts.find(UUID.fromString(token.getSubject()));
            if (account == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sesión no vigente.");
            return account.view();
        });
    }

    @PostMapping("/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Cerrar sesión", tags = "Autenticación",
        description = "Revoca la sesión actual.", security = @SecurityRequirement(name = "JWT"))
    @ApiResponse(responseCode = "204", description = "Sesión revocada.")
    @ApiResponse(responseCode = "401", description = "Sesión ausente, inválida o revocada.", content = @Content)
    Mono<Void> logout(@AuthenticationPrincipal Jwt token) {
        return blocking(() -> {
            Number version = token.getClaim("ver");
            accounts.revoke(UUID.fromString(token.getSubject()), version.intValue());
            return true;
        }).then();
    }

    @GetMapping("/usuarios")
    @Operation(summary = "Listar cajeros", tags = "Cajeros",
        description = "Rol ADMINISTRADOR.", security = @SecurityRequirement(name = "JWT"))
    @ApiResponse(responseCode = "200", description = "Lista de cajeros.", useReturnTypeSchema = true)
    @ApiResponse(responseCode = "401", description = "JWT ausente o inválido.", content = @Content)
    @ApiResponse(responseCode = "403", description = "Rol sin permiso.", content = @Content)
    Mono<List<Accounts.UserView>> list() {
        return blocking(accounts::cashiers);
    }

    @GetMapping("/usuarios/{id}")
    @Operation(summary = "Consultar un cajero", tags = "Cajeros",
        description = "Rol ADMINISTRADOR. Identifica al cajero mediante su UUID.", security = @SecurityRequirement(name = "JWT"))
    @ApiResponse(responseCode = "200", description = "Perfil del cajero.", useReturnTypeSchema = true)
    @ApiResponse(responseCode = "400", description = "UUID inválido.", content = @Content)
    @ApiResponse(responseCode = "401", description = "JWT ausente o inválido.", content = @Content)
    @ApiResponse(responseCode = "403", description = "Rol sin permiso.", content = @Content)
    @ApiResponse(responseCode = "404", description = "Cajero no encontrado.", content = @Content)
    Mono<Accounts.UserView> get(@PathVariable UUID id) {
        return blocking(() -> accounts.cashier(id));
    }

    @PostMapping("/usuarios")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Registrar un cajero", tags = "Cajeros", description = "Rol ADMINISTRADOR.",
        security = @SecurityRequirement(name = "JWT"),
        requestBody = @io.swagger.v3.oas.annotations.parameters.RequestBody(required = true,
            content = @Content(schema = @Schema(implementation = CashierCreate.class))))
    @ApiResponse(responseCode = "201", description = "Cajero registrado.", useReturnTypeSchema = true)
    @ApiResponse(responseCode = "400", description = "Datos del cajero inválidos.", content = @Content)
    @ApiResponse(responseCode = "401", description = "JWT ausente o inválido.", content = @Content)
    @ApiResponse(responseCode = "403", description = "Rol sin permiso.", content = @Content)
    @ApiResponse(responseCode = "409", description = "Nombre de usuario en uso.", content = @Content)
    Mono<Accounts.UserView> create(@RequestBody Map<String, Object> body) {
        validate(body, USER_FIELDS);
        return blocking(() -> accounts.create((String) body.get("username"), (String) body.get("nombre"), (String) body.get("password")));
    }

    @PatchMapping("/usuarios/{id}")
    @Operation(summary = "Actualizar un cajero", tags = "Cajeros",
        description = "Rol ADMINISTRADOR. Envía al menos un campo para actualizar.",
        security = @SecurityRequirement(name = "JWT"),
        requestBody = @io.swagger.v3.oas.annotations.parameters.RequestBody(required = true,
            content = @Content(schema = @Schema(implementation = CashierUpdate.class))))
    @ApiResponse(responseCode = "200", description = "Cajero actualizado.", useReturnTypeSchema = true)
    @ApiResponse(responseCode = "400", description = "UUID o datos inválidos.", content = @Content)
    @ApiResponse(responseCode = "401", description = "JWT ausente o inválido.", content = @Content)
    @ApiResponse(responseCode = "403", description = "Rol sin permiso.", content = @Content)
    @ApiResponse(responseCode = "404", description = "Cajero no encontrado.", content = @Content)
    @ApiResponse(responseCode = "409", description = "Nombre de usuario en uso.", content = @Content)
    Mono<Accounts.UserView> update(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        validate(body, USER_FIELDS);
        return blocking(() -> accounts.update(id, (String) body.get("username"), (String) body.get("nombre"), (String) body.get("password")));
    }

    @DeleteMapping("/usuarios/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Eliminar un cajero", tags = "Cajeros",
        description = "Rol ADMINISTRADOR.", security = @SecurityRequirement(name = "JWT"))
    @ApiResponse(responseCode = "204", description = "Cajero eliminado.")
    @ApiResponse(responseCode = "400", description = "UUID inválido.", content = @Content)
    @ApiResponse(responseCode = "401", description = "JWT ausente o inválido.", content = @Content)
    @ApiResponse(responseCode = "403", description = "Rol sin permiso.", content = @Content)
    @ApiResponse(responseCode = "404", description = "Cajero no encontrado.", content = @Content)
    Mono<Void> delete(@PathVariable UUID id) {
        return blocking(() -> { accounts.delete(id); return true; }).then();
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<Map<String, String>> error(ResponseStatusException error) {
        String reason = error.getStatusCode().is5xxServerError() || error.getReason() == null
            ? "No se pudo completar la solicitud." : error.getReason();
        return ResponseEntity.status(error.getStatusCode()).body(Map.of("mensaje", reason));
    }

    private static void validate(Map<String, Object> body, Set<String> allowed) {
        if (body.entrySet().stream().anyMatch(entry -> !allowed.contains(entry.getKey()) || !(entry.getValue() instanceof String))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Envía solo los campos de texto permitidos.");
        }
    }

    private static <T> Mono<T> blocking(Callable<T> operation) {
        return Mono.fromCallable(operation).subscribeOn(Schedulers.boundedElastic());
    }
}
