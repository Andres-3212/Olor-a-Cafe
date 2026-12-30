from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from ..limites import MINUTO, limitar_por_ip
from ..models import AutorResena, Producto, Resena
from ..schemas import Id, ResenaEntrada, ResenaSalida
from ..seguridad import BaseDatos, UsuarioActual, requerir_admin, requerir_usuario

router = APIRouter(prefix="/api/resenas", tags=["reseñas"])


@router.get("", response_model=list[ResenaSalida])
def listar(db: BaseDatos):
    ultimas = db.scalars(select(Resena).order_by(Resena.id.desc()).limit(50)).all()
    return ultimas[::-1]


@router.post(
    "",
    response_model=ResenaSalida,
    status_code=201,
    dependencies=[Depends(requerir_usuario), Depends(limitar_por_ip("resenas", 5, 10 * MINUTO))],
)
def crear(datos: ResenaEntrada, db: BaseDatos, usuario: UsuarioActual):
    if db.scalar(select(Producto.id).where(Producto.nombre == datos.producto).limit(1)) is None:
        raise HTTPException(404, "El producto no existe")
    autor = AutorResena(usuario_id=usuario.id, producto=datos.producto)
    resena = Resena(**datos.model_dump(), autor=autor)
    db.add(resena)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Ya escribiste una reseña de este producto")
    return resena


@router.delete("/{resena_id}", status_code=204, dependencies=[Depends(requerir_admin)])
def eliminar(resena_id: Id, db: BaseDatos):
    resena = db.get(Resena, resena_id)
    if resena is None:
        raise HTTPException(404, "La reseña no existe")
    db.delete(resena)
    db.commit()
