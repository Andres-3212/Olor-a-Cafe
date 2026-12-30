from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from ..config import COOKIE_SEGURA
from ..limites import (
    FALLOS_POR_CUENTA,
    FALLOS_POR_IP_Y_CUENTA,
    HORA,
    IP_CONOCIDA,
    MINUTO,
    ip_cliente,
    limitar_por_ip,
)
from ..models import Usuario
from ..schemas import CuentaSalida, InicioSesion, Registro, UsuarioSalida
from ..seguridad import (
    COOKIE,
    BaseDatos,
    UsuarioOpcional,
    abrir_sesion,
    cerrar_sesion,
    cifrar_contrasena,
    guardar_cookie,
    verificar_contrasena,
)

router = APIRouter(prefix="/api/auth", tags=["autenticación"])


@router.post(
    "/registro",
    response_model=UsuarioSalida,
    status_code=201,
    dependencies=[Depends(limitar_por_ip("registro", 10, HORA))],
)
def registrar(datos: Registro, db: BaseDatos):
    usuario = Usuario(
        nombre=datos.nombre,
        correo=datos.correo,
        contrasena=cifrar_contrasena(datos.contrasena),
    )
    db.add(usuario)
    try:
        db.commit()
    except IntegrityError:
        raise HTTPException(409, "Este correo ya está registrado, ingresa otro")
    return usuario


@router.post(
    "/login",
    response_model=CuentaSalida,
    dependencies=[Depends(limitar_por_ip("login", 20, MINUTO))],
)
def iniciar_sesion(
    datos: InicioSesion, peticion: Request, respuesta: Response, db: BaseDatos
):
    # Se cuenta antes de verificar, para que las peticiones simultáneas no se
    # salten el límite, y se olvida si la contraseña es correcta.
    clave_ip = f"{ip_cliente(peticion)} {datos.correo}"
    FALLOS_POR_IP_Y_CUENTA.consumir(db, clave_ip)
    if not IP_CONOCIDA.en_uso(db, clave_ip):
        FALLOS_POR_CUENTA.consumir(db, datos.correo)

    usuario = db.scalar(select(Usuario).where(Usuario.correo == datos.correo))
    guardada = usuario.contrasena if usuario else None
    # Suelta la conexión: verificar puede tener que esperar turno.
    db.commit()
    token = None
    if verificar_contrasena(datos.contrasena, guardada):
        # Solo se dice a quien ya demostró conocer la contraseña.
        if datos.solo_admin and not usuario.es_admin:
            FALLOS_POR_IP_Y_CUENTA.olvidar(db, clave_ip)
            FALLOS_POR_CUENTA.olvidar(db, datos.correo)
            raise HTTPException(403, "Esta cuenta no es de administrador")
        token = abrir_sesion(db, usuario.id, guardada)
    if token is None:
        raise HTTPException(401, "Usuario no existe, por favor verifique los datos")
    FALLOS_POR_IP_Y_CUENTA.olvidar(db, clave_ip)
    FALLOS_POR_CUENTA.olvidar(db, datos.correo)
    IP_CONOCIDA.contar(db, clave_ip)
    guardar_cookie(respuesta, token)
    return usuario


@router.post("/logout", status_code=204)
def salir(respuesta: Response, db: BaseDatos, sesion: Annotated[str | None, Cookie()] = None):
    if sesion:
        cerrar_sesion(db, sesion)
        # Solo si llegó: así otro sitio, desde el que no se envía, no puede borrarla.
        respuesta.delete_cookie(COOKIE, httponly=True, samesite="lax", secure=COOKIE_SEGURA)


@router.get("/yo", response_model=CuentaSalida | None)
def usuario_actual(usuario: UsuarioOpcional):
    return usuario
