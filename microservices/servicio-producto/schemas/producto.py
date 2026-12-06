from typing import Annotated
from unicodedata import category, normalize

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, model_validator
from pydantic.json_schema import SkipJsonSchema


def plain_text(value):
    if not isinstance(value, str):
        raise ValueError("Debe enviarse texto")
    value = normalize("NFC", value).strip()
    if any(char in "<>" or category(char) in {"Cc", "Cf"} for char in value):
        raise ValueError("Usa texto sin etiquetas ni caracteres de control")
    return value


ProductName = Annotated[str, Field(min_length=1, max_length=80), BeforeValidator(plain_text)]
Description = Annotated[str, Field(min_length=1, max_length=100), BeforeValidator(plain_text)]
Price = Annotated[float, Field(ge=0, le=1_000_000_000, allow_inf_nan=False, strict=True)]
Stock = Annotated[int, Field(ge=0, le=2**53 - 1, strict=True)]

class ProductoBase(BaseModel):
    nombre: str
    descripcion: str
    precio: float
    stock: int

class ProductoResponse(ProductoBase):
    codigo: int
    model_config = ConfigDict(from_attributes=True)


class ProductoCreate(ProductoBase):
    model_config = ConfigDict(extra="forbid")
    nombre: ProductName
    descripcion: Description
    precio: Price
    stock: Stock


class ProductoUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", json_schema_extra={"minProperties": 1})
    nombre: ProductName | SkipJsonSchema[None] = Field(default_factory=lambda: None)
    descripcion: Description | SkipJsonSchema[None] = Field(default_factory=lambda: None)
    precio: Price | SkipJsonSchema[None] = Field(default_factory=lambda: None)
    stock: Stock | SkipJsonSchema[None] = Field(default_factory=lambda: None)

    @model_validator(mode="after")
    def validar_cambios(self):
        cambios = self.model_dump(exclude_unset=True)
        if not cambios or None in cambios.values():
            raise ValueError("Envía al menos un campo para actualizar y evita valores nulos")
        return self
