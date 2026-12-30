from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select

from ..models import Posicion, Producto
from ..schemas import Id, ProductoEdicion, ProductoEntrada, ProductoSalida
from ..seguridad import BaseDatos, requerir_admin

router = APIRouter(prefix="/api", tags=["productos"])
solo_admin = [Depends(requerir_admin)]

# Página del menú donde aparecen los productos nuevos de cada categoría.
PAGINA_POR_CATEGORIA = {
    "BEBIDAS CALIENTES": "bebidas-calientes",
    "BEBIDAS FRIAS": "bebidas-frias-3",
    "COMIDA DE LA CASA": "comida-de-la-casa-2",
    "PAQUETES": "paquetes",
}


def _siguiente_posicion(db, categoria: str) -> Posicion:
    pagina = PAGINA_POR_CATEGORIA[categoria]
    ultimo = db.scalar(select(func.max(Posicion.orden)).where(Posicion.pagina == pagina))
    return Posicion(pagina=pagina, orden=0 if ultimo is None else ultimo + 1)


def _buscar(db, producto_id: int) -> Producto:
    producto = db.get(Producto, producto_id)
    if producto is None:
        raise HTTPException(404, "El producto no existe")
    return producto


@router.get("/menu/{pagina}", response_model=list[ProductoSalida])
def productos_de_pagina(pagina: str, db: BaseDatos):
    return db.scalars(
        select(Producto).join(Posicion).where(Posicion.pagina == pagina).order_by(Posicion.orden)
    ).all()


@router.get("/productos", response_model=list[ProductoSalida])
def listar(db: BaseDatos):
    return db.scalars(select(Producto).order_by(Producto.id)).all()


@router.post(
    "/productos", response_model=ProductoSalida, status_code=201, dependencies=solo_admin
)
def crear(datos: ProductoEntrada, db: BaseDatos):
    producto = Producto(**datos.model_dump(), posiciones=[_siguiente_posicion(db, datos.categoria)])
    db.add(producto)
    db.commit()
    return producto


@router.put("/productos/{producto_id}", response_model=ProductoSalida, dependencies=solo_admin)
def editar(producto_id: Id, datos: ProductoEdicion, db: BaseDatos):
    producto = _buscar(db, producto_id)
    if datos.categoria != producto.categoria:
        producto.posiciones = [_siguiente_posicion(db, datos.categoria)]
    for campo, valor in datos.model_dump(exclude_none=True).items():
        setattr(producto, campo, valor)
    db.commit()
    return producto


@router.delete("/productos/{producto_id}", status_code=204, dependencies=solo_admin)
def eliminar(producto_id: Id, db: BaseDatos):
    db.delete(_buscar(db, producto_id))
    db.commit()
