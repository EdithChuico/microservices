from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from config.database import obtener_db
from schemas.producto import ProductoCreate, ProductoResponse, ProductoUpdate
from controllers import producto_controller
from security import protect_products


class ProductError(BaseModel):
    detail: str


class DeleteProductResult(BaseModel):
    mensaje: str


product_not_found = {404: {"description": "Producto no encontrado.", "model": ProductError}}

router = APIRouter(
    tags=["Productos"],
    dependencies=[Depends(protect_products)],
    responses={
        401: {"description": "JWT ausente o inválido.", "model": ProductError},
        403: {"description": "Rol sin permiso.", "model": ProductError},
    },
)

@router.get(
    "",
    response_model=list[ProductoResponse],
    summary="Listar productos",
    description="Devuelve los productos del catálogo. Roles ADMINISTRADOR y USUARIO.",
    response_description="Catálogo de productos.",
)
def listar_productos(db:Session = Depends(obtener_db)):
    return producto_controller.obtener_productos(db)

@router.get(
    "/{codigo}",
    response_model=ProductoResponse,
    summary="Consultar producto",
    description="Busca un producto por su código. Roles ADMINISTRADOR y USUARIO.",
    response_description="Producto encontrado.",
    responses=product_not_found,
)
def obtener_producto_por_id(codigo: int, db: Session = Depends(obtener_db)):
    producto = producto_controller.obtener_productos_id(db, codigo)
    if producto is None:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    return producto

@router.post(
    "",
    response_model=ProductoResponse,
    summary="Registrar producto",
    description="Registra nombre, descripción, precio y stock. Rol USUARIO.",
    response_description="Producto registrado.",
)
def registrar_producto(datos: ProductoCreate, db: Session = Depends(obtener_db)):
    return producto_controller.crear_producto(db, datos)

@router.put(
    "/{codigo}",
    response_model=ProductoResponse,
    summary="Reemplazar los datos de un producto",
    description="Actualiza todos los campos del producto identificado por su código. Rol USUARIO.",
    response_description="Producto actualizado.",
    responses=product_not_found,
)
def modificar_producto(codigo:int, datos:ProductoCreate, db: Session = Depends(obtener_db)):
    producto = producto_controller.actualizar_producto(db, codigo, datos)
    if producto is None:
        raise HTTPException(404, "Producto no encontrado")
    return producto

@router.patch(
    "/{codigo}",
    response_model=ProductoResponse,
    summary="Actualizar parcialmente un producto",
    description="Envía al menos un campo y omite los campos que deseas conservar. Rol USUARIO.",
    response_description="Producto actualizado.",
    responses=product_not_found,
)
def modificar_producto_parcial(codigo: int, datos: ProductoUpdate, db: Session = Depends(obtener_db)):
    producto = producto_controller.actualizar_producto(db, codigo, datos)
    if producto is None:
        raise HTTPException(404, "Producto no encontrado")
    return producto

@router.delete(
    "/{codigo}",
    response_model=DeleteProductResult,
    summary="Eliminar producto",
    description="Elimina del catálogo el producto identificado por su código. Rol ADMINISTRADOR.",
    response_description="Confirmación de eliminación.",
    responses=product_not_found,
)
def borrar_producto(codigo: int, db: Session = Depends(obtener_db)):
    producto_eliminado = producto_controller.eliminar_producto(db, codigo)
    if producto_eliminado is None:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    return {"mensaje": "Producto Eliminado correctamente"}
