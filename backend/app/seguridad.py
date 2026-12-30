import hashlib
import hmac
import os
import secrets
from datetime import timedelta
from threading import BoundedSemaphore
from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, Response
from sqlalchemy import case, select, update
from sqlalchemy.orm import Session, joinedload

from .config import COOKIE_SEGURA, DIAS_SESION
from .database import obtener_db
from .models import Recuperacion, Sesion, Usuario, ahora
from .schemas import Registro

COOKIE = "sesion"
BaseDatos = Annotated[Session, Depends(obtener_db)]


# scrypt es costoso a propósito: como mucho ocupa la mitad de los núcleos, para
# que una avalancha de inicios de sesión no detenga el resto del sitio.
_TURNOS_SCRYPT = BoundedSemaphore(max(1, (os.cpu_count() or 1) // 2))


def _scrypt(contrasena: str, sal: bytes) -> bytes:
    if not _TURNOS_SCRYPT.acquire(timeout=2):
        raise HTTPException(503, "El servidor está ocupado, inténtalo de nuevo")
    try:
        return hashlib.scrypt(contrasena.encode(), salt=sal, n=2**14, r=8, p=5, dklen=32)
    finally:
        _TURNOS_SCRYPT.release()


def cifrar_contrasena(contrasena: str) -> str:
    sal = secrets.token_bytes(16)
    return f"{sal.hex()}${_scrypt(contrasena, sal).hex()}"


# Se compara contra este valor cuando el correo no existe, para que la
# respuesta tarde lo mismo y no revele qué correos están registrados.
_HASH_FALSO = cifrar_contrasena(secrets.token_hex(16))


def verificar_contrasena(contrasena: str, guardada: str | None) -> bool:
    sal, esperado = (guardada or _HASH_FALSO).split("$")
    coincide = hmac.compare_digest(_scrypt(contrasena, bytes.fromhex(sal)).hex(), esperado)
    return coincide and guardada is not None


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def abrir_sesion(db: Session, usuario_id: int, contrasena_verificada: str) -> str | None:
    """Abre una sesión, o devuelve None si la contraseña cambió tras verificarla."""
    db.query(Sesion).filter(Sesion.expira < ahora()).delete()
    # No cambia nada, pero bloquea la fila: un cambio de contraseña simultáneo
    # queda antes (y aquí no hay coincidencia) o después (y borra esta sesión).
    vigente = db.execute(
        update(Usuario)
        .where(Usuario.id == usuario_id, Usuario.contrasena == contrasena_verificada)
        .values(contrasena=contrasena_verificada)
        .execution_options(synchronize_session=False)
    )
    if vigente.rowcount != 1:
        db.rollback()
        return None
    token = secrets.token_urlsafe(32)
    db.add(
        Sesion(
            token_hash=hash_token(token),
            usuario_id=usuario_id,
            expira=ahora() + timedelta(days=DIAS_SESION),
        )
    )
    db.commit()
    return token


def guardar_cookie(respuesta: Response, token: str) -> None:
    respuesta.set_cookie(
        COOKIE,
        token,
        max_age=DIAS_SESION * 24 * 3600,
        httponly=True,
        samesite="lax",
        secure=COOKIE_SEGURA,
    )


def cerrar_sesion(db: Session, token: str) -> None:
    db.query(Sesion).filter(Sesion.token_hash == hash_token(token)).delete()
    db.commit()


def cerrar_accesos(db: Session, usuario_id: int) -> None:
    """Borra las sesiones y los enlaces de recuperación.

    Hay que llamarla después de guardar la contraseña nueva: ver abrir_sesion.
    """
    db.query(Sesion).filter(Sesion.usuario_id == usuario_id).delete()
    db.query(Recuperacion).filter(Recuperacion.usuario_id == usuario_id).delete()


class CuentaCambiada(Exception):
    """La cuenta cambió de correo mientras se convertía en administradora."""


def asignar_admin(db: Session, usuario: Usuario | None, datos: Registro) -> Usuario:
    """Crea un administrador, o convierte la cuenta `usuario`. No hace commit.

    El registro no comprueba de quién es el correo: quien lo registró antes no debe
    quedar con acceso, así que se cambia la contraseña y se cierran las sesiones.
    Lanza CuentaCambiada si la cuenta ya no tiene el correo de `datos`: podría ser
    ahora el de otra persona, que recuperaría la contraseña.
    """
    contrasena = cifrar_contrasena(datos.contrasena)
    if usuario is None:
        usuario = Usuario(
            nombre=datos.nombre, correo=datos.correo, contrasena=contrasena, es_admin=True
        )
        db.add(usuario)
        db.flush()
        return usuario
    if not usuario.es_admin:
        # No se conservan los datos que puso quien registró la cuenta.
        usuario.contacto = None
    # Comprueba el correo y escribe en una sola instrucción: no puede cambiar en medio.
    convertida = db.execute(
        update(Usuario)
        .where(Usuario.id == usuario.id, Usuario.correo == datos.correo)
        .values(
            nombre=case((Usuario.es_admin, Usuario.nombre), else_=datos.nombre),
            contrasena=contrasena,
            es_admin=True,
        )
        .execution_options(synchronize_session=False)
    )
    if convertida.rowcount != 1:
        db.rollback()
        raise CuentaCambiada
    db.refresh(usuario)
    cerrar_accesos(db, usuario.id)
    return usuario


def usuario_opcional(
    db: BaseDatos, sesion: Annotated[str | None, Cookie()] = None
) -> Usuario | None:
    if not sesion:
        return None
    # Una sola consulta para la sesión y los permisos: si la cuenta recibe permisos en
    # este instante, una sesión que se está cerrando no llega a usarlos.
    return db.scalar(
        select(Usuario)
        .join(Sesion, Sesion.usuario_id == Usuario.id)
        .where(Sesion.token_hash == hash_token(sesion), Sesion.expira > ahora())
        .options(joinedload(Usuario.dueno))
    )


UsuarioOpcional = Annotated[Usuario | None, Depends(usuario_opcional)]


def requerir_usuario(usuario: UsuarioOpcional) -> Usuario:
    if usuario is None:
        raise HTTPException(401, "Debes iniciar sesión")
    return usuario


UsuarioActual = Annotated[Usuario, Depends(requerir_usuario)]


def requerir_admin(usuario: UsuarioActual) -> Usuario:
    if not usuario.es_admin:
        raise HTTPException(403, "Solo los administradores pueden hacer esto")
    return usuario


def requerir_dueno(usuario: UsuarioActual) -> Usuario:
    if not usuario.es_dueno:
        raise HTTPException(403, "Solo el dueño puede hacer esto")
    return usuario
