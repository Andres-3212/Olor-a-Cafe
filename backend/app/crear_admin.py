"""Crea un administrador, o convierte en administrador a un usuario existente.

Uso: python -m app.crear_admin correo@ejemplo.com [--dueno] [--cambiar-clave]

Pide una contraseña nueva cada vez que da permisos, y cierra las sesiones abiertas de
la cuenta: nadie comprueba de quién es el correo, y quien lo puso antes en su cuenta
no debe quedar con acceso.

Con --dueno la cuenta queda además como dueña (superusuario): ve las ventas y el
inventario en /dueno, y registra desde allí a los demás administradores. También pide
la contraseña si la cuenta ya era administradora.

Con --cambiar-clave cambia además la contraseña de quien ya es administrador.
"""

import sys
from getpass import getpass

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from .database import Base, SesionLocal, motor
from .models import Dueno, Usuario
from .schemas import REGLAS_CONTRASENA, Registro
from .seguridad import CuentaCambiada, asignar_admin


def _buscar(db, correo: str) -> Usuario | None:
    return db.scalar(select(Usuario).where(Usuario.correo == correo))


def main() -> None:
    argumentos = sys.argv[1:]
    opciones = {a for a in argumentos if a in ("--cambiar-clave", "--dueno")}
    argumentos = [a for a in argumentos if a not in opciones]
    if len(argumentos) != 1 or argumentos[0].startswith("-"):
        sys.exit(__doc__)
    correo = argumentos[0].strip().lower()
    Base.metadata.create_all(motor)
    with SesionLocal() as db:
        usuario = _buscar(db, correo)
        es_dueno = usuario is not None and usuario.es_dueno
        da_permisos = usuario is None or not usuario.es_admin
        if "--dueno" in opciones and not es_dueno:
            da_permisos = True
    if da_permisos or "--cambiar-clave" in opciones:
        try:
            datos = Registro(
                nombre="Administrador", correo=correo, contrasena=getpass("Contraseña nueva: ")
            )
        except ValidationError:
            sys.exit(f"El correo no es válido o la contraseña es débil. {REGLAS_CONTRASENA}.")
        # La cuenta se busca otra vez: pudo cambiar mientras se escribía la contraseña.
        with SesionLocal() as db:
            try:
                usuario = asignar_admin(db, _buscar(db, correo), datos)
                if "--dueno" in opciones and usuario.dueno is None:
                    usuario.dueno = Dueno()
                es_dueno = usuario.es_dueno
                db.commit()
            except (CuentaCambiada, IntegrityError):
                sys.exit("La cuenta acaba de cambiar. No se dieron permisos: inténtalo de nuevo.")
    print(f"{correo} ahora es {'dueño' if es_dueno else 'administrador'}.")


if __name__ == "__main__":
    main()
