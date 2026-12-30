"""Límites de uso contra abusos.

Se guardan en la base de datos: valen también cuando el sitio funciona con varios
procesos, como en Vercel.
"""

import hashlib
from datetime import timedelta
from ipaddress import IPv6Address, ip_address

from fastapi import Depends, HTTPException, Request
from sqlalchemy import case, delete, select
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.orm import Session

from .config import EN_VERCEL
from .database import obtener_db
from .models import Intento, ahora

MINUTO = 60
HORA = 60 * MINUTO


class Limite:
    """Permite `maximo` usos por clave en cada periodo de `segundos`.

    El periodo empieza con el primer uso. `nombre` distingue los límites entre sí.
    Los métodos hacen commit: hay que llamarlos sin cambios a medias en `db`, y los
    objetos ya leídos se vuelven a consultar.
    """

    def __init__(self, nombre: str, maximo: int, segundos: int):
        self.nombre = nombre
        self.maximo = maximo
        self.segundos = segundos

    def _hash(self, clave: str) -> str:
        return hashlib.sha256(f"{self.nombre} {clave}".encode()).hexdigest()

    def consumir(self, db: Session, clave: str) -> None:
        """Cuenta un uso, o responde 429 si ya no quedan."""
        usos, espera = self.contar(db, clave)
        if usos > self.maximo:
            raise HTTPException(
                429,
                "Demasiados intentos, espera unos minutos y vuelve a intentarlo",
                headers={"Retry-After": str(espera)},
            )

    def contar(self, db: Session, clave: str) -> tuple[int, int]:
        """Cuenta un uso. Devuelve los del periodo y los segundos que le quedan."""
        momento = ahora()
        dialecto = postgresql if db.get_bind().dialect.name == "postgresql" else sqlite
        nuevo = dialecto.insert(Intento).values(
            clave_hash=self._hash(clave),
            usos=1,
            vence=momento + timedelta(seconds=self.segundos),
        )
        vencido = Intento.vence <= momento
        # Una sola instrucción cuenta y consulta: las peticiones simultáneas no
        # pueden saltarse el límite.
        usos, vence = db.execute(
            nuevo.on_conflict_do_update(
                index_elements=[Intento.clave_hash],
                set_={
                    "usos": case((vencido, 1), else_=Intento.usos + 1),
                    "vence": case((vencido, nuevo.excluded.vence), else_=Intento.vence),
                },
            ).returning(Intento.usos, Intento.vence)
        ).one()
        db.commit()
        if usos == 1:
            # Quita las claves vencidas para que la tabla no crezca sin fin.
            db.execute(
                delete(Intento).where(Intento.vence <= momento),
                execution_options={"synchronize_session": False},
            )
            db.commit()
        return usos, max(0, int((vence - momento).total_seconds())) + 1

    def en_uso(self, db: Session, clave: str) -> bool:
        """Si la clave tiene usos en su periodo actual. No cuenta uno nuevo."""
        vigente = select(Intento.usos).where(
            Intento.clave_hash == self._hash(clave), Intento.vence > ahora()
        )
        return db.scalar(vigente) is not None

    def olvidar(self, db: Session, clave: str) -> None:
        db.execute(
            delete(Intento).where(Intento.clave_hash == self._hash(clave)),
            execution_options={"synchronize_session": False},
        )
        db.commit()


def ip_cliente(peticion: Request) -> str:
    if EN_VERCEL:
        # Vercel reemplaza lo que envíe el cliente, así que no se puede falsificar.
        texto = peticion.headers.get("x-forwarded-for", "").split(",")[0].strip()
    else:
        # Detrás de nginx, uvicorn la toma de X-Forwarded-For (ver Dockerfile).
        texto = peticion.client.host if peticion.client else ""
    try:
        ip = ip_address(texto)
    except ValueError:
        return texto
    if isinstance(ip, IPv6Address):
        if ip.ipv4_mapped:
            return str(ip.ipv4_mapped)
        # Un mismo cliente IPv6 suele disponer de todo un bloque /64.
        return ip.exploded[:19]
    return texto


def limitar_por_ip(nombre: str, maximo: int, segundos: int):
    """Dependencia que limita las peticiones de cada dirección IP a una ruta."""
    limite = Limite(nombre, maximo, segundos)

    def dependencia(peticion: Request, db: Session = Depends(obtener_db)) -> None:
        limite.consumir(db, ip_cliente(peticion))

    return dependencia


# Intentos fallidos de inicio de sesión. El primero frena a quien adivina desde
# una IP sin dejar fuera al dueño; el segundo, a quien usa muchas IP a la vez.
# El segundo no se aplica desde las IP donde la cuenta ya inició sesión: si no,
# cualquiera podría dejar fuera a otra persona fallando a propósito.
FALLOS_POR_IP_Y_CUENTA = Limite("fallos-ip-cuenta", 5, 15 * MINUTO)
FALLOS_POR_CUENTA = Limite("fallos-cuenta", 50, 15 * MINUTO)
# No es un límite: recuerda durante 30 días las IP donde entró cada cuenta.
IP_CONOCIDA = Limite("ip-conocida", 0, 30 * 24 * HORA)
# Contraseña actual incorrecta en "Mi cuenta", por sesión: con una sesión robada no se
# puede impedir que el dueño de la cuenta cambie la contraseña desde la suya.
FALLOS_EN_MI_CUENTA = Limite("fallos-mi-cuenta", 5, 15 * MINUTO)
# Este no se olvida al acertar: frena a quien, desde su propia cuenta, prueba qué
# correos están registrados u ocupa el servidor verificando contraseñas.
CAMBIOS_EN_MI_CUENTA = Limite("cambios-mi-cuenta", 20, HORA)
