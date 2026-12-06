from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.openapi.docs import get_swagger_ui_html
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles
from config.database import engine, Base
from router.producto_router import router as producto_router
from security import public_key
import os
ENVIRONMENT = os.getenv("ENVIRONMENT", "production")
app= FastAPI(
    title="Mercado Verde · Productos",
    description=(
        "Para probar las operaciones, abre Swagger desde el Gateway y autoriza con el JWT devuelto por POST /api/auth/login. "
        "Ambos roles pueden consultar. USUARIO puede registrar y actualizar. ADMINISTRADOR puede eliminar."
    ),
    version="1.0",
    redirect_slashes=False,
    docs_url=None,
    openapi_url="/doc/openapi.json",
    servers=[{"url": "/"}],
)
Base.metadata.create_all(bind=engine);
public_key()
app.include_router(producto_router, prefix="/api/productos")
app.include_router(producto_router, prefix="/api", include_in_schema=False)

swagger_assets = Path("/opt/swagger-ui")
if swagger_assets.is_dir():
    app.mount("/doc/assets", StaticFiles(directory=swagger_assets), name="swagger-assets")
    app.mount("/productos/doc/assets", StaticFiles(directory=swagger_assets), name="gateway-swagger-assets")


@app.get("/doc", include_in_schema=False)
@app.get("/doc/", include_in_schema=False)
@app.get("/productos/doc", include_in_schema=False)
@app.get("/productos/doc/", include_in_schema=False)
def swagger_docs(request: Request):
    base = "." if request.url.path.endswith("/") else "doc"
    assets = f"{base}/assets" if swagger_assets.is_dir() else "https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.36.0"
    return get_swagger_ui_html(
        openapi_url=f"{base}/openapi.json",
        title=f"{app.title} · Swagger UI",
        swagger_js_url=f"{assets}/swagger-ui-bundle.js",
        swagger_css_url=f"{assets}/swagger-ui.css",
        swagger_favicon_url="data:,",
        swagger_ui_parameters={"persistAuthorization": False, "validatorUrl": None},
    )


@app.get("/productos/doc/openapi.json", include_in_schema=False)
@app.get("/openapi.json", include_in_schema=False)
def openapi_document():
    return app.openapi()


@app.get("/docs", include_in_schema=False)
def legacy_docs():
    return RedirectResponse("/doc")


@app.get("/", include_in_schema=False)
def inicio():
    return {"mensaje": "Servicio"}
