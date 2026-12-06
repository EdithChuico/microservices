package com.example.api_gateway.security;

import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusReactiveJwtDecoder;
import org.springframework.stereotype.Component;

@Component
public class Tokens {
    public static final String ISSUER = "mercado-verde";
    public static final String WEB = "mercado-web";
    public static final String INTERNAL = "mercado-servicios";
    public static final long WEB_SECONDS = 900;
    private final JwtEncoder encoder;
    private final RSAPublicKey publicKey;

    public Tokens(@Value("${JWT_PUBLIC_KEY}") String publicKey, @Value("${JWT_PRIVATE_KEY}") String privateKey)
            throws GeneralSecurityException {
        var rsa = KeyFactory.getInstance("RSA");
        this.publicKey = (RSAPublicKey) rsa.generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(publicKey)));
        var signer = (RSAPrivateKey) rsa.generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(privateKey)));
        if (this.publicKey.getModulus().bitLength() < 2048 || !this.publicKey.getModulus().equals(signer.getModulus())) {
            throw new IllegalArgumentException("Las claves RSA de JWT deben corresponder y tener al menos 2048 bits");
        }
        var jwk = new RSAKey.Builder(this.publicKey).privateKey(signer).build();
        this.encoder = new NimbusJwtEncoder(new ImmutableJWKSet<>(new JWKSet(jwk)));
    }

    NimbusReactiveJwtDecoder webDecoder() {
        var decoder = NimbusReactiveJwtDecoder.withPublicKey(publicKey).build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
            JwtValidators.createDefaultWithIssuer(ISSUER),
            token -> List.of(WEB).equals(token.getAudience()) && token.getExpiresAt() != null
                && Instant.now().isBefore(token.getExpiresAt()) && token.getSubject() != null
                && token.getClaims().get("ver") instanceof Number
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token"))
        ));
        return decoder;
    }

    String forWeb(Accounts.Account account) {
        return sign(account.id().toString(), account.role(), account.version(), WEB, WEB_SECONDS);
    }

    String forService(Jwt user) {
        return sign(user.getSubject(), user.getClaimAsString("role"), null, INTERNAL, 30);
    }

    private String sign(String subject, String role, Integer version, String audience, long seconds) {
        var now = Instant.now();
        var claims = JwtClaimsSet.builder().issuer(ISSUER).subject(subject).audience(List.of(audience))
            .issuedAt(now).expiresAt(now.plusSeconds(seconds)).id(UUID.randomUUID().toString()).claim("role", role);
        if (version != null) claims.claim("ver", version);
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(SignatureAlgorithm.RS256).build(), claims.build()))
            .getTokenValue();
    }
}
