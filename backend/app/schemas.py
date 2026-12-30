import re
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints

Categoria = Literal["BEBIDAS CALIENTES", "BEBIDAS FRIAS", "COMIDA DE LA CASA", "PAQUETES"]


def texto(maximo: int, patron: str | None = None):
    return Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=maximo, pattern=patron),
    ]


# Solo la dirección: "Nombre <ana@cafe.co>" o "a@b.co,c@d.co" harían que varias
# cuentas recibieran el correo en un mismo buzón.
_PARTE = r"[^@\s\x00-\x1f\x7f<>()\[\],;:\\\"]+"
_CORREO = rf"^{_PARTE}@{_PARTE}\.{_PARTE}$"
Correo = Annotated[
    str,
    StringConstraints(strip_whitespace=True, to_lower=True, max_length=254, pattern=_CORREO),
]


# Mayor entero que admite SQLite.
Id = Annotated[int, Field(ge=1, le=2**63 - 1)]

REGLAS_CONTRASENA = (
    "La contraseña debe tener al menos 8 caracteres, una mayúscula, un número "
    "y un carácter especial"
)


def _contrasena_fuerte(valor: str) -> str:
    # Las mismas reglas están en los formularios (componentes/Acceso.jsx).
    if (
        len(valor) < 8
        or not any(c.isupper() for c in valor)
        or not any(c in "0123456789" for c in valor)
        or not any(not c.isalnum() and not c.isspace() for c in valor)
    ):
        raise ValueError(REGLAS_CONTRASENA)
    return valor


ContrasenaNueva = Annotated[str, Field(max_length=200), AfterValidator(_contrasena_fuerte)]


class Credenciales(BaseModel):
    correo: Correo
    # Sin reglas de fortaleza: las cuentas anteriores a ellas deben poder entrar.
    contrasena: str = Field(min_length=1, max_length=200)


class InicioSesion(Credenciales):
    # Lo envía el inicio de sesión de administradores, que rechaza las demás cuentas.
    solo_admin: bool = False


class Registro(Credenciales):
    nombre: texto(50)
    contrasena: ContrasenaNueva


class PersonalEntrada(Registro):
    # Confirma que se convierte en administradora una cuenta de cliente que ya existe.
    convertir: bool = False


class SolicitudRecuperacion(BaseModel):
    correo: Correo


class Restablecimiento(BaseModel):
    token: str = Field(min_length=1, max_length=200)
    contrasena: ContrasenaNueva


class UsuarioSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    correo: str
    es_admin: bool
    es_dueno: bool


class CuentaSalida(UsuarioSalida):
    telefono: str


# "+57 310 123-4567" se guarda como "+573101234567". Vacío lo borra.
Telefono = Annotated[
    str,
    BeforeValidator(lambda v: re.sub(r"[\s().-]", "", v) if isinstance(v, str) else v),
    Field(pattern=r"^(\+?[0-9]{7,15})?$"),
]


class CuentaEntrada(BaseModel):
    nombre: texto(50)
    correo: Correo
    telefono: Telefono
    # Solo hace falta para cambiar el correo.
    contrasena_actual: str = Field("", max_length=200)


class TelefonoEntrada(BaseModel):
    telefono: Annotated[Telefono, Field(min_length=1)]


class CambioContrasena(BaseModel):
    contrasena_actual: str = Field(min_length=1, max_length=200)
    contrasena: ContrasenaNueva


class ProductoEntrada(BaseModel):
    nombre: texto(100)
    descripcion: texto(500)
    precio: int = Field(ge=0, le=100_000_000)
    cantidad: int = Field(ge=0, le=1_000_000)
    categoria: Categoria
    # URL externa o ruta del propio sitio, como /imagenes/productos/brownie.jpg
    imagen: texto(2000, r"^(https?://|/)")


class ProductoEdicion(ProductoEntrada):
    # Sin cantidad se conservan las existencias: así, editar el precio no deshace
    # lo que hayan descontado los pedidos mientras tanto.
    cantidad: int | None = Field(None, ge=0, le=1_000_000)


class ProductoSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    presentacion: str
    descripcion: str
    precio: int
    cantidad: int
    categoria: str
    imagen: str


class LineaEntrada(BaseModel):
    producto_id: Id
    cantidad: int = Field(ge=1, le=100)


class PedidoEntrada(BaseModel):
    lineas: list[LineaEntrada] = Field(min_length=1, max_length=100)


class PagoEntrada(BaseModel):
    # Pasarela simulada: el resultado lo decide quien paga. Nunca se reciben datos
    # de tarjetas ni de cuentas.
    metodo: Literal["tarjeta", "pse", "daviplata"]
    aprobado: bool


# Los de un pedido pagado, que cambia el vendedor.
EstadoPreparacion = Literal["pagado", "listo", "entregado"]
EstadoPedido = Literal["pendiente", "cancelado"] | EstadoPreparacion


class CambioEstado(BaseModel):
    # El que veía quien lo cambia: si otra persona se adelantó, no se aplica.
    anterior: EstadoPreparacion
    estado: EstadoPreparacion


class PagoSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    aprobado: bool
    metodo: str
    referencia: str


class LineaSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    # Vacío si el producto se eliminó.
    producto_id: int | None
    nombre: str
    precio: int
    cantidad: int


class PedidoSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    creado: datetime
    total: int
    estado: EstadoPedido
    segundos_restantes: int
    segundos_para_recoger: float | None
    lineas: list[LineaSalida]
    pago: PagoSalida | None


class ClientePedido(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    nombre: str
    telefono: str


class PedidoDelPanel(BaseModel):
    id: int
    creado: datetime
    total: int
    estado: EstadoPedido
    # Vacío si se pidió sin cuenta (antes se podía) o si la cuenta ya no existe.
    cliente: ClientePedido | None
    lineas: list[LineaSalida]


class ProductoVendido(BaseModel):
    nombre: str
    unidades: int
    total: int


class VentasPeriodo(BaseModel):
    total: int
    pedidos: int
    cancelados: int
    mas_vendidos: list[ProductoVendido]


class VentasDia(BaseModel):
    fecha: date
    total: int
    pedidos: int


class ResumenVentas(BaseModel):
    dia: VentasPeriodo
    semana: VentasPeriodo
    mes: VentasPeriodo
    por_dia: list[VentasDia]


class ResenaEntrada(BaseModel):
    producto: texto(100)
    texto: texto(1000)


class ResenaSalida(ResenaEntrada):
    model_config = ConfigDict(from_attributes=True)

    id: int
