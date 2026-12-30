from datetime import datetime, timedelta, timezone

from sqlalchemy import DateTime, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .config import MINUTOS_PAGO, MINUTOS_PREPARACION
from .database import Base


def ahora() -> datetime:
    # Sin zona horaria (siempre UTC): SQLite no la conserva.
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Usuario(Base):
    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(50))
    correo: Mapped[str] = mapped_column(String(254), unique=True)
    contrasena: Mapped[str] = mapped_column(String(255))
    es_admin: Mapped[bool] = mapped_column(default=False)
    dueno: Mapped["Dueno | None"] = relationship()
    contacto: Mapped["Contacto | None"] = relationship(cascade="all, delete-orphan")

    @property
    def telefono(self) -> str:
        return self.contacto.telefono if self.contacto else ""

    @property
    def es_dueno(self) -> bool:
        return self.es_admin and self.dueno is not None


class Dueno(Base):
    """Administradores que además son dueños del negocio (superusuarios).

    Es una tabla y no una columna de `usuarios` para que las bases de datos que ya
    existen no necesiten cambios.
    """

    __tablename__ = "duenos"

    usuario_id: Mapped[int] = mapped_column(
        ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True
    )


class Contacto(Base):
    """Teléfono de una cuenta. Es una tabla por la misma razón que `duenos`."""

    __tablename__ = "contactos"

    usuario_id: Mapped[int] = mapped_column(
        ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True
    )
    telefono: Mapped[str] = mapped_column(String(20))


class Sesion(Base):
    __tablename__ = "sesiones"

    # Se guarda el hash del token: quien lea la base de datos no puede usarlo.
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"))
    expira: Mapped[datetime] = mapped_column(DateTime)
    usuario: Mapped[Usuario] = relationship()


class Recuperacion(Base):
    """Enlace para elegir una contraseña nueva. Se borra al usarlo."""

    __tablename__ = "recuperaciones"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"))
    expira: Mapped[datetime] = mapped_column(DateTime)
    usuario: Mapped[Usuario] = relationship()


class Intento(Base):
    """Usos de una clave en su periodo actual (ver limites.py)."""

    __tablename__ = "intentos"

    # Hash de la clave, que contiene la IP o el correo.
    clave_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    usos: Mapped[int]
    vence: Mapped[datetime] = mapped_column(DateTime)


class Producto(Base):
    __tablename__ = "productos"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(100))
    # Texto corto que aparece en la tarjeta del menú, por ejemplo "12oz".
    presentacion: Mapped[str] = mapped_column(String(50), default="")
    descripcion: Mapped[str] = mapped_column(String(500))
    # Pesos colombianos, sin decimales.
    precio: Mapped[int]
    cantidad: Mapped[int] = mapped_column(default=100)
    categoria: Mapped[str] = mapped_column(String(50))
    imagen: Mapped[str] = mapped_column(Text)
    posiciones: Mapped[list["Posicion"]] = relationship(
        cascade="all, delete-orphan", back_populates="producto"
    )


class Posicion(Base):
    """Lugar de un producto en una página. Un producto puede salir en varias."""

    __tablename__ = "posiciones"
    __table_args__ = (UniqueConstraint("pagina", "orden"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    pagina: Mapped[str] = mapped_column(String(50), index=True)
    orden: Mapped[int]
    producto_id: Mapped[int] = mapped_column(ForeignKey("productos.id", ondelete="CASCADE"))
    producto: Mapped[Producto] = relationship(back_populates="posiciones")


class Pedido(Base):
    __tablename__ = "pedidos"

    id: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    creado: Mapped[datetime] = mapped_column(DateTime, default=ahora)
    total: Mapped[int]
    usuario: Mapped[Usuario | None] = relationship()
    lineas: Mapped[list["LineaPedido"]] = relationship(cascade="all, delete-orphan")
    pago: Mapped["Pago | None"] = relationship(cascade="all, delete-orphan")
    preparacion: Mapped["Preparacion | None"] = relationship(cascade="all, delete-orphan")

    @property
    def vence(self) -> datetime:
        return self.creado + timedelta(minutes=MINUTOS_PAGO)

    @property
    def estado(self) -> str:
        """Solo un pedido pagado es una venta. Sin pago a tiempo, queda cancelado.

        Después de "pagado", el vendedor lo pasa a "listo" y a "entregado".
        """
        if self.pago is None:
            return "pendiente" if ahora() < self.vence else "cancelado"
        if not self.pago.aprobado:
            return "cancelado"
        if self.preparacion is None:
            return "pagado"
        return "listo" if self.preparacion.entregado is None else "entregado"

    @property
    def segundos_para_recoger(self) -> float | None:
        """Tiempo estimado, negativo si ya pasó. Solo mientras se alista."""
        if self.estado != "pagado":
            return None
        listo = self.pago.creado + timedelta(minutes=MINUTOS_PREPARACION)
        return (listo - ahora()).total_seconds()


class Pago(Base):
    """Resultado definitivo del pago de un pedido: aprobado, o rechazado o cancelado.

    Es una tabla y no columnas de `pedidos` para que las bases de datos que ya
    existen no necesiten cambios. La clave impide pagar dos veces un pedido.
    """

    __tablename__ = "pagos"

    pedido_id: Mapped[int] = mapped_column(
        ForeignKey("pedidos.id", ondelete="CASCADE"), primary_key=True
    )
    aprobado: Mapped[bool]
    # Vacío si se canceló sin intentar pagarlo.
    metodo: Mapped[str] = mapped_column(String(20), default="")
    referencia: Mapped[str] = mapped_column(String(20))
    creado: Mapped[datetime] = mapped_column(DateTime, default=ahora, index=True)


class Preparacion(Base):
    """Pedido que el vendedor ya marcó como listo, y quizá como entregado.

    Es una tabla por la misma razón que `pagos`.
    """

    __tablename__ = "preparaciones"

    pedido_id: Mapped[int] = mapped_column(
        ForeignKey("pedidos.id", ondelete="CASCADE"), primary_key=True
    )
    listo: Mapped[datetime] = mapped_column(DateTime, default=ahora)
    entregado: Mapped[datetime | None] = mapped_column(DateTime)


class LineaPedido(Base):
    __tablename__ = "lineas_pedido"

    id: Mapped[int] = mapped_column(primary_key=True)
    pedido_id: Mapped[int] = mapped_column(ForeignKey("pedidos.id", ondelete="CASCADE"))
    producto_id: Mapped[int | None] = mapped_column(ForeignKey("productos.id", ondelete="SET NULL"))
    # Copia del nombre y precio: el pedido no cambia si luego se edita el producto.
    nombre: Mapped[str] = mapped_column(String(160))
    precio: Mapped[int]
    cantidad: Mapped[int]


class Resena(Base):
    __tablename__ = "resenas"

    id: Mapped[int] = mapped_column(primary_key=True)
    producto: Mapped[str] = mapped_column(String(100))
    texto: Mapped[str] = mapped_column(String(1000))
    creada: Mapped[datetime] = mapped_column(DateTime, default=ahora)
    autor: Mapped["AutorResena | None"] = relationship(cascade="all, delete-orphan")


class AutorResena(Base):
    """Quién escribió una reseña. Es una tabla por la misma razón que `duenos`.

    La restricción permite una reseña de cada producto por cuenta.
    """

    __tablename__ = "autores_resena"
    __table_args__ = (UniqueConstraint("usuario_id", "producto"),)

    resena_id: Mapped[int] = mapped_column(
        ForeignKey("resenas.id", ondelete="CASCADE"), primary_key=True
    )
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"))
    producto: Mapped[str] = mapped_column(String(100))
