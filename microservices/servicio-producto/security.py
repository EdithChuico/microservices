import os
from base64 import b64decode
from functools import lru_cache

import jwt
from cryptography.hazmat.primitives.serialization import load_der_public_key
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

bearer = HTTPBearer(auto_error=False, scheme_name="JWT", bearerFormat="JWT")


@lru_cache
def public_key():
    return load_der_public_key(b64decode(os.environ["JWT_PUBLIC_KEY"], validate=True))


def protect_products(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
):
    if not credentials:
        raise HTTPException(401, "Se requiere un token interno válido.", headers={"WWW-Authenticate": "Bearer"})

    try:
        claims = jwt.decode(
            credentials.credentials,
            public_key(),
            algorithms=["RS256"],
            issuer="mercado-verde",
            audience="mercado-servicios",
            options={"require": ["exp", "iat", "sub", "role"]},
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            401, "Se requiere un token interno válido.", headers={"WWW-Authenticate": "Bearer"}
        ) from None

    role = claims["role"]
    if request.method in ("GET", "HEAD"):
        allowed = role in ("ADMINISTRADOR", "USUARIO")
    else:
        allowed = role == ("ADMINISTRADOR" if request.method == "DELETE" else "USUARIO")
    if not allowed:
        raise HTTPException(403, "Operación no permitida para este rol.")
