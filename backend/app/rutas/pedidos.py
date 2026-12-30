import secrets
from collections import Counter
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import joinedload, selectinload
from sqlalchemy.orm.exc import StaleDataError

from ..limites import MINUTO, limitar_por_ip
from ..models import LineaPedido, Pago, Pedido, Preparacion, Producto, Usuario, ahora
from ..schemas import (
    CambioEstado,
    Id,
    PagoEntrada,
    PedidoDelPanel,
    PedidoEntrada,
    PedidoSalida,
)
from ..seguridad import BaseDatos, UsuarioActual, requerir_admin

router = APIRouter(prefix="/api/pedidos", tags=["pedidos"])

MAXIMO_EN_EL_PANEL = 100
MAXIMO_EN_EL_HISTORIAL = 50


def _en_utc(fecha: datetime) -> datetime:
    """Con la zona horaria, para que el navegador no la tome por hora local."""
    return fecha.replace(tzinfo=timezone.utc)


def _sin_existencias(producto: Producto | None) -> HTTPException:
    if producto is None:
        return HTTPException(404, "Un producto del pedido ya no está disponible")
    nombre = f"{producto.nombre} {producto.presentacion}".strip()
    if producto.cantidad == 0:
        return HTTPException(409, f"{nombre} está agotado")
    return HTTPException(409, f"Unidades disponibles de {nombre}: {producto.cantidad}")


def _salida(pedido: Pedido) -> PedidoSalida:
    pendiente = pedido.estado == "pendiente"
    restantes = int((pedido.vence - ahora()).total_seconds()) + 1 if pendiente else 0
    return PedidoSalida(
        id=pedido.id,
        creado=_en_utc(pedido.creado),
        total=pedido.total,
        estado=pedido.estado,
        segundos_restantes=max(0, restantes),
        segundos_para_recoger=pedido.segundos_para_recoger,
        lineas=pedido.lineas,
        pago=pedido.pago,
    )


def _del_panel(pedido: Pedido) -> PedidoDelPanel:
    return PedidoDelPanel(
        id=pedido.id,
        creado=_en_utc(pedido.creado),
        total=pedido.total,
        estado=pedido.estado,
        cliente=pedido.usuario,
        lineas=pedido.lineas,
    )


def _buscar(db, pedido_id: int, usuario: Usuario) -> Pedido:
    pedido = db.get(Pedido, pedido_id)
    # La misma respuesta si es de otra persona: no revela qué pedidos existen.
    if pedido is None or pedido.usuario_id != usuario.id:
        raise HTTPException(404, "El pedido no existe")
    return pedido


@router.post(
    "",
    response_model=PedidoSalida,
    status_code=201,
    dependencies=[Depends(limitar_por_ip("pedidos", 10, 10 * MINUTO))],
)
def registrar(datos: PedidoEntrada, db: BaseDatos, usuario: UsuarioActual):
    """Deja el pedido pendiente de pago. Las existencias se descuentan al pagarlo."""
    if not usuario.telefono:
        raise HTTPException(400, "Escribe tu número telefónico en «Mi cuenta» para poder pedir")
    pedidas = Counter()
    for linea in datos.lineas:
        pedidas[linea.producto_id] += linea.cantidad

    # Los precios salen de la base de datos, nunca de lo que envía el navegador.
    productos = {p.id: p for p in db.scalars(select(Producto).where(Producto.id.in_(pedidas)))}
    for producto_id, cantidad in pedidas.items():
        producto = productos.get(producto_id)
        if producto is None or producto.cantidad < cantidad:
            raise _sin_existencias(producto)

    lineas = []
    for linea in datos.lineas:
        producto = productos[linea.producto_id]
        lineas.append(
            LineaPedido(
                producto_id=producto.id,
                nombre=f"{producto.nombre} {producto.presentacion}".strip(),
                precio=producto.precio,
                cantidad=linea.cantidad,
            )
        )
    pedido = Pedido(
        usuario_id=usuario.id,
        total=sum(linea.precio * linea.cantidad for linea in lineas),
        lineas=lineas,
    )
    db.add(pedido)
    db.commit()
    return _salida(pedido)


@router.get("", response_model=list[PedidoSalida])
def historial(db: BaseDatos, usuario: UsuarioActual):
    """Los últimos pedidos de quien pregunta."""
    pedidos = db.scalars(
        select(Pedido)
        .where(Pedido.usuario_id == usuario.id)
        .options(
            joinedload(Pedido.pago),
            joinedload(Pedido.preparacion),
            selectinload(Pedido.lineas),
        )
        .order_by(Pedido.id.desc())
        .limit(MAXIMO_EN_EL_HISTORIAL)
    )
    return [_salida(p) for p in pedidos]


@router.get(
    "/todos", response_model=list[PedidoDelPanel], dependencies=[Depends(requerir_admin)]
)
def todos(db: BaseDatos):
    """Los pedidos sin entregar, por antiguos que sean, y los últimos de todos.

    Con el nombre y el teléfono que el cliente tiene hoy en su cuenta.
    """
    consulta = (
        select(Pedido)
        .options(
            joinedload(Pedido.usuario).joinedload(Usuario.contacto),
            joinedload(Pedido.pago),
            joinedload(Pedido.preparacion),
            selectinload(Pedido.lineas),
        )
        .order_by(Pedido.id.desc())
    )
    sin_entregar = consulta.where(
        Pedido.pago.has(Pago.aprobado),
        ~Pedido.preparacion.has(Preparacion.entregado.is_not(None)),
    )
    pedidos = {p.id: p for p in db.scalars(consulta.limit(MAXIMO_EN_EL_PANEL))}
    pedidos |= {p.id: p for p in db.scalars(sin_entregar)}
    return [_del_panel(pedidos[i]) for i in sorted(pedidos, reverse=True)]


@router.put(
    "/{pedido_id}/estado",
    response_model=PedidoDelPanel,
    dependencies=[Depends(requerir_admin)],
)
def cambiar_estado(pedido_id: Id, datos: CambioEstado, db: BaseDatos):
    """Marca un pedido pagado como listo o entregado, o deshace esa marca."""
    pedido = db.get(Pedido, pedido_id)
    if pedido is None:
        raise HTTPException(404, "El pedido no existe")
    conflicto = HTTPException(409, "El estado de este pedido ya había cambiado")
    if pedido.estado != datos.anterior:
        raise conflicto
    if datos.estado == "pagado":
        pedido.preparacion = None
    else:
        if pedido.preparacion is None:
            pedido.preparacion = Preparacion()
        pedido.preparacion.entregado = ahora() if datos.estado == "entregado" else None
    try:
        db.commit()
    except (IntegrityError, StaleDataError):
        # Otra persona lo cambió en este mismo instante.
        db.rollback()
        raise conflicto
    return _del_panel(pedido)


@router.get("/{pedido_id}", response_model=PedidoSalida)
def consultar(pedido_id: Id, db: BaseDatos, usuario: UsuarioActual):
    return _salida(_buscar(db, pedido_id, usuario))


def _cerrar(db, pedido: Pedido, aprobado: bool, metodo: str = "") -> None:
    """Guarda el resultado del pago. No hace commit."""
    if pedido.pago is not None and pedido.pago.aprobado:
        raise HTTPException(409, "Este pedido ya está pagado")
    if pedido.estado == "cancelado":
        raise HTTPException(409, "Este pedido está cancelado")
    referencia = f"SIM-{secrets.token_hex(4).upper()}"
    db.add(Pago(pedido_id=pedido.id, aprobado=aprobado, metodo=metodo, referencia=referencia))
    try:
        db.flush()
    except IntegrityError:
        # Otra petición lo pagó o canceló en este mismo instante.
        db.rollback()
        raise HTTPException(409, "Este pedido ya se había procesado")


def _descontar(db, pedido: Pedido) -> HTTPException | None:
    """Descuenta las unidades del pedido, o devuelve el error si no alcanzan."""
    pedidas = Counter()
    for linea in pedido.lineas:
        if linea.producto_id is None:
            return _sin_existencias(None)
        pedidas[linea.producto_id] += linea.cantidad
    # Cada UPDATE comprueba y descuenta a la vez: dos pagos simultáneos no pueden
    # llevarse las mismas unidades. Siempre en el mismo orden, para que no se
    # bloqueen entre sí.
    for producto_id, cantidad in sorted(pedidas.items()):
        descontado = db.execute(
            update(Producto)
            .where(Producto.id == producto_id, Producto.cantidad >= cantidad)
            .values(cantidad=Producto.cantidad - cantidad)
            .execution_options(synchronize_session=False)
        )
        if descontado.rowcount != 1:
            return _sin_existencias(db.get(Producto, producto_id, populate_existing=True))
    return None


@router.post(
    "/{pedido_id}/pago",
    response_model=PedidoSalida,
    dependencies=[Depends(limitar_por_ip("pagos", 30, 10 * MINUTO))],
)
def pagar(pedido_id: Id, datos: PagoEntrada, db: BaseDatos, usuario: UsuarioActual):
    """Pasarela simulada: no cobra nada. Una real confirmaría aquí el pago con el banco."""
    pedido = _buscar(db, pedido_id, usuario)
    _cerrar(db, pedido, datos.aprobado, datos.metodo)
    if datos.aprobado and (error := _descontar(db, pedido)):
        # Se agotó mientras pagaba: se deshace todo y el pedido queda cancelado.
        db.rollback()
        _cerrar(db, pedido, aprobado=False)
        db.commit()
        raise error
    db.commit()
    return _salida(pedido)


@router.post("/{pedido_id}/cancelar", response_model=PedidoSalida)
def cancelar(pedido_id: Id, db: BaseDatos, usuario: UsuarioActual):
    pedido = _buscar(db, pedido_id, usuario)
    _cerrar(db, pedido, aprobado=False)
    db.commit()
    return _salida(pedido)
