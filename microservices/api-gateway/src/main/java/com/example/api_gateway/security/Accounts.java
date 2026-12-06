package com.example.api_gateway.security;

import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class Accounts {
    public static final String ADMIN = "ADMINISTRADOR";
    public static final String CASHIER = "USUARIO";
    private static final String COLUMNS = "id, username, nombre, password_hash, role, version";
    private static final RowMapper<Account> MAPPER = (rs, row) -> new Account(
        rs.getObject("id", UUID.class), rs.getString("username"), rs.getString("nombre"),
        rs.getString("password_hash"), rs.getString("role"), rs.getInt("version")
    );

    private final JdbcTemplate db;
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(12);
    private final String dummyHash;

    public Accounts(JdbcTemplate db, @Value("${ADMIN_USERNAME:administrador}") String admin,
                    @Value("${ADMIN_PASSWORD:}") String initialPassword) {
        this.db = db;
        var adminUsername = username(admin);
        checkPassword(initialPassword);
        db.execute("""
            CREATE TABLE IF NOT EXISTS mercado_usuarios (
                id UUID PRIMARY KEY,
                username VARCHAR(32) NOT NULL UNIQUE,
                nombre VARCHAR(80) NOT NULL,
                password_hash VARCHAR(60) NOT NULL,
                role VARCHAR(13) NOT NULL CHECK (role IN ('ADMINISTRADOR', 'USUARIO')),
                version INTEGER NOT NULL DEFAULT 1
            )
            """);
        dummyHash = passwords.encode(UUID.randomUUID().toString());
        db.update("""
            INSERT INTO mercado_usuarios (id, username, nombre, password_hash, role)
            VALUES (?, ?, ?, ?, ?) ON CONFLICT (username) DO NOTHING
            """, UUID.randomUUID(), adminUsername, "Administrador", passwords.encode(initialPassword), ADMIN);
        if (!ADMIN.equals(findByUsername(adminUsername).role())) {
            throw new IllegalStateException("ADMIN_USERNAME coincide con el usuario de un cajero");
        }
    }

    record Account(UUID id, String username, String nombre, String hash, String role, int version) {
        UserView view() { return new UserView(id, username, nombre, role); }
    }

    public record UserView(UUID id, String username, String nombre, String role) {}

    private Account findByUsername(String username) {
        return db.query("SELECT " + COLUMNS + " FROM mercado_usuarios WHERE username = ?", MAPPER, username)
            .stream().findFirst().orElse(null);
    }

    Account find(UUID id) {
        return db.query("SELECT " + COLUMNS + " FROM mercado_usuarios WHERE id = ?", MAPPER, id)
            .stream().findFirst().orElse(null);
    }

    Account login(String name, String password) {
        if (name == null || password == null || password.length() > 72
                || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw invalidLogin();
        }
        var account = findByUsername(name.strip().toLowerCase(Locale.ROOT));
        boolean valid = passwords.matches(password, account == null ? dummyHash : account.hash());
        if (!valid || account == null) throw invalidLogin();
        return account;
    }

    public List<UserView> cashiers() {
        return db.query("SELECT " + COLUMNS + " FROM mercado_usuarios WHERE role = ? ORDER BY username", MAPPER, CASHIER)
            .stream().map(Account::view).toList();
    }

    public UserView cashier(UUID id) {
        var account = find(id);
        if (account == null || !CASHIER.equals(account.role())) throw missing();
        return account.view();
    }

    public UserView create(String username, String nombre, String password) {
        var account = new Account(UUID.randomUUID(), username(username), displayName(nombre), hash(password), CASHIER, 1);
        try {
            db.update("""
                INSERT INTO mercado_usuarios (id, username, nombre, password_hash, role)
                VALUES (?, ?, ?, ?, ?)
                """, account.id(), account.username(), account.nombre(), account.hash(), CASHIER);
        } catch (DuplicateKeyException error) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "El nombre de usuario ya está en uso.");
        }
        return account.view();
    }

    public UserView update(UUID id, String username, String nombre, String password) {
        if (username == null && nombre == null && password == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Envía al menos un campo para actualizar.");
        }
        String newUsername = username == null ? null : username(username);
        String newName = nombre == null ? null : displayName(nombre);
        String newHash = password == null ? null : hash(password);
        try {
            return db.query("""
                UPDATE mercado_usuarios SET username = COALESCE(?, username), nombre = COALESCE(?, nombre),
                    password_hash = COALESCE(?, password_hash),
                    version = version + CASE WHEN CAST(? AS VARCHAR) IS NULL THEN 0 ELSE 1 END
                WHERE id = ? AND role = ?
                RETURNING id, username, nombre, password_hash, role, version
                """, MAPPER, newUsername, newName, newHash, newHash, id, CASHIER)
                .stream().findFirst().map(Account::view).orElseThrow(Accounts::missing);
        } catch (DuplicateKeyException error) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "El nombre de usuario ya está en uso.");
        }
    }

    public void delete(UUID id) {
        if (db.update("DELETE FROM mercado_usuarios WHERE id = ? AND role = ?", id, CASHIER) == 0) throw missing();
    }

    void revoke(UUID id, int version) {
        db.update("UPDATE mercado_usuarios SET version = version + 1 WHERE id = ? AND version = ?", id, version);
    }

    private String hash(String password) {
        checkPassword(password);
        return passwords.encode(password);
    }

    private static void checkPassword(String password) {
        if (password == null || password.length() < 12 || password.length() > 72
                || password.getBytes(StandardCharsets.UTF_8).length > 72
                || password.codePoints().anyMatch(Character::isISOControl)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Usa una contraseña de al menos 12 caracteres y hasta 72 bytes.");
        }
    }

    private static String username(String value) {
        String normalized = value == null ? "" : value.strip().toLowerCase(Locale.ROOT);
        if (!normalized.matches("[a-z0-9][a-z0-9_.-]{2,31}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El usuario debe tener entre 3 y 32 letras, números, puntos, guiones o guiones bajos.");
        }
        return normalized;
    }

    private static String displayName(String value) {
        String normalized = value == null ? "" : Normalizer.normalize(value, Normalizer.Form.NFC).strip();
        if (normalized.isEmpty() || normalized.length() > 80 || normalized.codePoints().anyMatch(
                code -> Character.isISOControl(code) || Character.getType(code) == Character.FORMAT || code == '<' || code == '>')) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escribe un nombre visible de hasta 80 caracteres.");
        }
        return normalized;
    }

    private static ResponseStatusException invalidLogin() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Usuario o contraseña incorrectos.");
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Cajero no encontrado.");
    }
}
