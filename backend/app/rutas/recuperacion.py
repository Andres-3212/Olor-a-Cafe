"""Recuperación de la contraseña con un enlace de un solo uso enviado por correo."""

import logging
import secrets
from datetime import timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from .. import config, correo
from ..limites import (
    FALLOS_POR_CUENTA,
    FALLOS_POR_IP_Y_CUENTA,
    HORA,
    MINUTO,
    Limite,
    ip_cliente,
    limitar_por_ip,
)
from ..models import Recuperacion, Sesion, Usuario, ahora
from ..schemas import Restablecimiento, SolicitudRecuperacion
from ..seguridad import BaseDatos, cifrar_contrasena, hash_token

router = APIRouter(prefix="/api/auth", tags=["autenticación"])
registro = logging.getLogger("uvicorn.error")

# Evita que se llene de correos el buzón de otra persona.
CORREOS_POR_CUENTA = Limite("correos-cuenta", 5, HORA)
# Menor que el anterior, para que una sola persona no agote los correos de otra.
CORREOS_POR_IP_Y_CUENTA = Limite("correos-ip-cuenta", 3, HORA)


def _buzon(direccion: str) -> str:
    """Buzón al que llega: "ana+x@cafe.co" y "ana@cafe.co" son el mismo."""
    local, dominio = direccion.split("@")
    local = local.split("+")[0] or local
    if dominio in ("gmail.com", "googlemail.com"):
        # Gmail ignora los puntos.
        local, dominio = local.replace(".", ""), "gmail.com"
    return f"{local}@{dominio}"


def _enviar_enlace(crear_sesion_db: sessionmaker[Session], direccion: str) -> None:
    with crear_sesion_db() as db:
        db.query(Recuperacion).filter(Recuperacion.expira < ahora()).delete()
        usuario = db.scalar(select(Usuario).where(Usuario.correo == direccion))
        token = secrets.token_urlsafe(32)
        if usuario:
            db.add(
                Recuperacion(
                    token_hash=hash_token(token),
                    usuario_id=usuario.id,
                    expira=ahora() + timedelta(minutes=config.MINUTOS_RECUPERACION),
                )
            )
        db.commit()
        if usuario is None:
            return
        destinatario = usuario.correo

    # El token va detrás de "#": el navegador no lo envía al servidor, y así no
    # queda en los registros del servidor.
    enlace = f"{config.SITIO_URL}/restablecer#{token}"
    try:
        correo.enviar(
            destinatario,
            "Recupera tu contraseña - Olor a Café Gourmet",
            # Sin el nombre: lo pudo poner otra persona al registrar este correo.
            "Hola:\n\n"
            f"Para elegir una contraseña nueva, abre este enlace:\n\n{enlace}\n\n"
            f"Funciona una sola vez y vence en {config.MINUTOS_RECUPERACION} minutos. "
            "Si no lo pediste, ignora este correo: tu contraseña no ha cambiado.\n",
        )
    except Exception:
        registro.exception("No se pudo enviar el correo de recuperación")


@router.post("/recuperar", status_code=204, dependencies=[Depends(limitar_por_ip("recuperar", 10, HORA))])
def solicitar(
    datos: SolicitudRecuperacion, peticion: Request, tareas: BackgroundTasks, db: BaseDatos
):
    if not correo.esta_configurado():
        raise HTTPException(
            503, "La recuperación por correo no está disponible, comunícate con la cafetería"
        )
    buzon = _buzon(datos.correo)
    CORREOS_POR_IP_Y_CUENTA.consumir(db, f"{ip_cliente(peticion)} {buzon}")
    CORREOS_POR_CUENTA.consumir(db, buzon)
    # La cuenta se busca después de responder: ni la respuesta ni lo que tarda
    # revelan si el correo está registrado.
    tareas.add_task(_enviar_enlace, sessionmaker(db.get_bind()), datos.correo)


@router.post(
    "/restablecer", status_code=204, dependencies=[Depends(limitar_por_ip("restablecer", 20, 15 * MINUTO))]
)
def restablecer(datos: Restablecimiento, peticion: Request, db: BaseDatos):
    vencido = HTTPException(400, "El enlace no es válido o ya venció, solicita uno nuevo")
    token_hash = hash_token(datos.token)
    guardada = db.get(Recuperacion, token_hash)
    if guardada is None or guardada.expira <= ahora():
        raise vencido
    usuario = guardada.usuario
    # Suelta la conexión: cifrar puede tener que esperar turno.
    db.commit()
    contrasena = cifrar_contrasena(datos.contrasena)

    # Si dos peticiones usan el mismo enlace a la vez, solo una borra la fila.
    usado = db.query(Recuperacion).filter(Recuperacion.token_hash == token_hash)
    if usado.delete(synchronize_session=False) != 1:
        db.rollback()
        raise vencido
    usuario.contrasena = contrasena
    # El teléfono lo pudo poner quien registró este correo sin ser suyo. El carrito lo
    # vuelve a pedir.
    usuario.contacto = None
    # Primero la contraseña y luego las sesiones: ver abrir_sesion.
    db.flush()
    for tabla in (Sesion, Recuperacion):
        db.query(tabla).filter(tabla.usuario_id == usuario.id).delete(synchronize_session=False)
    direccion = usuario.correo
    db.commit()
    FALLOS_POR_CUENTA.olvidar(db, direccion)
    FALLOS_POR_IP_Y_CUENTA.olvidar(db, f"{ip_cliente(peticion)} {direccion}")
