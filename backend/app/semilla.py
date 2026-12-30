"""Carga inicial de productos, tomada del menú y del panel del sitio original."""

import json
from pathlib import Path

from sqlalchemy import Engine, select, text
from sqlalchemy.orm import Session

from .database import Base
from .models import Posicion, Producto

ARCHIVO = Path(__file__).parent / "datos" / "productos.json"


def cargar_productos(db: Session) -> None:
    if db.scalar(select(Producto.id).limit(1)) is not None:
        return
    for datos in json.loads(ARCHIVO.read_text(encoding="utf-8")):
        posiciones = [Posicion(pagina=p, orden=o) for p, o in datos.pop("posiciones")]
        db.add(Producto(**datos, posiciones=posiciones))
    db.commit()


def preparar(motor: Engine) -> None:
    """Crea las tablas que falten y carga los productos si no hay ninguno."""
    with motor.begin() as conexion:
        if conexion.dialect.name == "postgresql":
            # En Vercel pueden arrancar varias copias a la vez: las demás esperan aquí
            # a que termine la primera.
            conexion.execute(text("SELECT pg_advisory_xact_lock(20260101)"))
        Base.metadata.create_all(conexion)
        with Session(conexion) as db:
            cargar_productos(db)
