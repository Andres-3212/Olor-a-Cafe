"""Panel del dueño: personal y seguimiento de ventas."""

from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError

from ..config import MINUTOS_PAGO, ZONA_HORARIA
from ..models import LineaPedido, Pago, Pedido, Usuario, ahora
from ..schemas import Id, PersonalEntrada, ResumenVentas, UsuarioSalida
from ..seguridad import BaseDatos, CuentaCambiada, asignar_admin, cerrar_accesos, requerir_dueno

router = APIRouter(prefix="/api/dueno", tags=["dueño"], dependencies=[Depends(requerir_dueno)])

DIAS_GRAFICA = 30
MAXIMO_MAS_VENDIDOS = 10


@router.get("/personal", response_model=list[UsuarioSalida])
def listar_personal(db: BaseDatos):
    return db.scalars(select(Usuario).where(Usuario.es_admin).order_by(Usuario.id)).all()


@router.post("/personal", response_model=UsuarioSalida, status_code=201)
def registrar_personal(datos: PersonalEntrada, db: BaseDatos):
    usuario = db.scalar(select(Usuario).where(Usuario.correo == datos.correo))
    if usuario and usuario.es_admin:
        raise HTTPException(400, "Este correo ya es de un administrador")
    # Convertir una cuenta reemplaza su contraseña: el dueño debe confirmarlo.
    es_de_cliente = HTTPException(409, "Este correo ya tiene una cuenta de cliente")
    if usuario and not datos.convertir:
        raise es_de_cliente
    try:
        usuario = asignar_admin(db, usuario, datos)
        db.commit()
    except IntegrityError:
        # Se registró como cliente en este mismo instante.
        db.rollback()
        raise es_de_cliente
    except CuentaCambiada:
        raise HTTPException(409, "La cuenta acaba de cambiar de correo, inténtalo de nuevo")
    return usuario


@router.delete("/personal/{usuario_id}", status_code=204)
def quitar_personal(usuario_id: Id, db: BaseDatos):
    """Quita los permisos. La cuenta se conserva como cliente."""
    usuario = db.get(Usuario, usuario_id)
    if usuario is None or not usuario.es_admin:
        raise HTTPException(404, "El administrador no existe")
    if usuario.es_dueno:
        raise HTTPException(400, "No se puede quitar el acceso al dueño")
    usuario.es_admin = False
    db.flush()
    cerrar_accesos(db, usuario.id)
    db.commit()


def _inicio_en_utc(dia: date) -> datetime:
    """Medianoche de ese día en la cafetería, como se guardan las fechas (ver models.ahora)."""
    return datetime.combine(dia, time()) - ZONA_HORARIA.utcoffset(None)


def _mas_vendidos(db, desde: datetime) -> list[dict]:
    filas = db.execute(
        select(
            LineaPedido.producto_id,
            LineaPedido.nombre,
            func.sum(LineaPedido.cantidad),
            func.sum(LineaPedido.cantidad * LineaPedido.precio),
        )
        .join(Pago, Pago.pedido_id == LineaPedido.pedido_id)
        .where(Pago.aprobado, Pago.creado >= desde)
        .group_by(LineaPedido.producto_id, LineaPedido.nombre)
        .order_by(func.max(LineaPedido.id))
    )
    # Un producto renombrado tiene varias filas: se suman con su último nombre. De
    # los productos eliminados solo queda el nombre.
    vendidos: dict[int | str, dict] = {}
    for producto_id, nombre, unidades, total in filas:
        vendido = vendidos.setdefault(producto_id or nombre, {"unidades": 0, "total": 0})
        vendido["nombre"] = nombre
        vendido["unidades"] += unidades
        vendido["total"] += total
    orden = sorted(vendidos.values(), key=lambda v: (-v["unidades"], -v["total"], v["nombre"]))
    return orden[:MAXIMO_MAS_VENDIDOS]


def _cancelados(db, desde: datetime) -> int:
    """Pedidos rechazados, cancelados o que nadie pagó a tiempo (ver Pedido.estado)."""
    limite = ahora() - timedelta(minutes=MINUTOS_PAGO)
    return db.scalar(
        select(func.count(Pedido.id))
        .outerjoin(Pago)
        .where(
            Pedido.creado >= desde,
            or_(Pago.aprobado.is_(False), Pago.pedido_id.is_(None) & (Pedido.creado <= limite)),
        )
    )


@router.get("/ventas", response_model=ResumenVentas)
def ventas(db: BaseDatos):
    hoy = (ahora() + ZONA_HORARIA.utcoffset(None)).date()
    primer_dia = hoy - timedelta(days=DIAS_GRAFICA - 1)
    inicios = {
        "dia": hoy,
        "semana": hoy - timedelta(days=hoy.weekday()),  # desde el lunes
        "mes": hoy.replace(day=1),
    }

    por_dia: dict[date, list[int]] = {}
    desde = _inicio_en_utc(min(primer_dia, *inicios.values()))
    for creado, total in db.execute(
        select(Pago.creado, Pedido.total)
        .join(Pedido)
        .where(Pago.aprobado, Pago.creado >= desde)
    ):
        dia = (creado + ZONA_HORARIA.utcoffset(None)).date()
        por_dia.setdefault(dia, []).append(total)

    resumen = {}
    for periodo, inicio in inicios.items():
        totales = [t for dia, del_dia in por_dia.items() if dia >= inicio for t in del_dia]
        resumen[periodo] = {
            "total": sum(totales),
            "pedidos": len(totales),
            "cancelados": _cancelados(db, _inicio_en_utc(inicio)),
            "mas_vendidos": _mas_vendidos(db, _inicio_en_utc(inicio)),
        }
    dias = [primer_dia + timedelta(days=i) for i in range(DIAS_GRAFICA)]
    return resumen | {
        "por_dia": [
            {"fecha": d, "total": sum(por_dia.get(d, [])), "pedidos": len(por_dia.get(d, []))}
            for d in dias
        ]
    }
