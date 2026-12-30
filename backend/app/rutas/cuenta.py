"""Mi cuenta: cada persona cambia sus propios datos."""

from typing import Annotated

from fastapi import APIRouter, Cookie, HTTPException, Request, Response
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError

from ..limites import CAMBIOS_EN_MI_CUENTA, FALLOS_EN_MI_CUENTA, ip_cliente
from ..models import Contacto, Recuperacion, Usuario
from ..schemas import CambioContrasena, CuentaEntrada, CuentaSalida, TelefonoEntrada
from ..seguridad import (
    BaseDatos,
    UsuarioActual,
    abrir_sesion,
    cerrar_accesos,
    cifrar_contrasena,
    guardar_cookie,
    hash_token,
    verificar_contrasena,
)

router = APIRouter(prefix="/api/cuenta", tags=["mi cuenta"])


def _comprobar_actual(
    db, usuario: Usuario, contrasena: str, peticion: Request, sesion: str
) -> str:
    """Evita que quien use una sesión que quedó abierta se apropie de la cuenta.

    Devuelve la contraseña guardada con la que se comparó. Los cambios deben exigir
    que siga siendo la misma: pudo cambiar mientras tanto, por ejemplo al recuperarla.
    """
    if not contrasena:
        raise HTTPException(400, "Escribe tu contraseña actual para cambiar el correo")
    CAMBIOS_EN_MI_CUENTA.consumir(db, ip_cliente(peticion))
    clave = f"{usuario.id} {hash_token(sesion)}"
    FALLOS_EN_MI_CUENTA.consumir(db, clave)
    guardada = usuario.contrasena
    # Suelta la conexión: verificar puede tener que esperar turno.
    db.commit()
    if not verificar_contrasena(contrasena, guardada):
        raise HTTPException(400, "La contraseña actual no es correcta")
    FALLOS_EN_MI_CUENTA.olvidar(db, clave)
    return guardada


def _guardar_telefono(usuario: Usuario, telefono: str) -> None:
    if not telefono:
        usuario.contacto = None
    elif usuario.contacto:
        usuario.contacto.telefono = telefono
    else:
        usuario.contacto = Contacto(telefono=telefono)


def _cambiar_si_sigue_igual(db, usuario_id: int, anterior: str, **valores) -> None:
    """Solo escribe si nadie cambió la contraseña desde que se comprobó."""
    cambiada = db.execute(
        update(Usuario)
        .where(Usuario.id == usuario_id, Usuario.contrasena == anterior)
        .values(**valores)
        .execution_options(synchronize_session=False)
    )
    if cambiada.rowcount != 1:
        db.rollback()
        raise HTTPException(409, "La contraseña acaba de cambiar, inicia sesión de nuevo")


@router.put("", response_model=CuentaSalida)
def editar(
    datos: CuentaEntrada,
    peticion: Request,
    db: BaseDatos,
    usuario: UsuarioActual,
    sesion: Annotated[str, Cookie()],
):
    if datos.correo != usuario.correo:
        anterior = _comprobar_actual(db, usuario, datos.contrasena_actual, peticion, sesion)
        usuario_id = usuario.id
        try:
            _cambiar_si_sigue_igual(db, usuario_id, anterior, correo=datos.correo)
        except IntegrityError:
            db.rollback()
            raise HTTPException(409, "Este correo ya está registrado, ingresa otro")
        # Los enlaces que se enviaron al correo anterior dejan de servir.
        db.query(Recuperacion).filter(Recuperacion.usuario_id == usuario_id).delete()
        db.refresh(usuario)
    _guardar_telefono(usuario, datos.telefono)
    usuario.nombre = datos.nombre
    db.commit()
    return usuario


@router.put("/telefono", response_model=CuentaSalida)
def guardar_telefono(datos: TelefonoEntrada, db: BaseDatos, usuario: UsuarioActual):
    """Para el carrito, que lo pide a quien todavía no lo tiene."""
    _guardar_telefono(usuario, datos.telefono)
    db.commit()
    return usuario


@router.put("/contrasena", status_code=204)
def cambiar_contrasena(
    datos: CambioContrasena,
    peticion: Request,
    respuesta: Response,
    db: BaseDatos,
    usuario: UsuarioActual,
    sesion: Annotated[str, Cookie()],
):
    """Cambia la contraseña y cierra las sesiones abiertas en otros dispositivos.

    La de este dispositivo se reemplaza: si alguien copió la cookie, deja de servirle.
    """
    usuario_id = usuario.id
    anterior = _comprobar_actual(db, usuario, datos.contrasena_actual, peticion, sesion)
    nueva = cifrar_contrasena(datos.contrasena)
    _cambiar_si_sigue_igual(db, usuario_id, anterior, contrasena=nueva)
    cerrar_accesos(db, usuario_id)
    guardar_cookie(respuesta, abrir_sesion(db, usuario_id, nueva))
