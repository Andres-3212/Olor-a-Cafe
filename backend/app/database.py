import re
from collections.abc import Iterator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import DATABASE_URL


class Base(DeclarativeBase):
    pass


def crear_motor(url: str, **opciones):
    # Neon y otros servicios dan la dirección sin el nombre del driver.
    url = re.sub(r"^postgres(ql)?://", "postgresql+psycopg://", url)
    if url.startswith("postgresql"):
        # Sin sentencias preparadas: fallan si un PgBouncer, como el de Neon, reparte
        # las consultas entre varias conexiones.
        opciones["connect_args"] = {"prepare_threshold": None}
    if not url.startswith("sqlite"):
        return create_engine(url, pool_pre_ping=True, **opciones)

    motor = create_engine(url, connect_args={"check_same_thread": False}, **opciones)

    @event.listens_for(motor, "connect")
    def activar_claves_foraneas(conexion, _):
        # SQLite ignora las claves foráneas si no se activan en cada conexión.
        conexion.execute("PRAGMA foreign_keys=ON")

    return motor


motor = crear_motor(DATABASE_URL)
SesionLocal = sessionmaker(motor)


def obtener_db() -> Iterator[Session]:
    with SesionLocal() as db:
        yield db
