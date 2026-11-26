from pydantic import BaseModel, ConfigDict, Field

class ProductoBase(BaseModel):
    nombre: str
    descripcion: str
    precio: float
    stock: int

class ProductoResponse(ProductoBase):
    codigo: int
    model_config = ConfigDict(from_attributes=True)


class ProductoCreate(ProductoBase):
    precio: float = Field(ge=0, allow_inf_nan=False)
    stock: int = Field(ge=0, le=2**63 - 1)
