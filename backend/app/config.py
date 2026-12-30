import os
from datetime import timedelta, timezone
from pathlib import Path

from dotenv import load_dotenv

RAIZ = Path(__file__).resolve().parent.parent
# Configuración local, en la carpeta principal (ver .env.ejemplo). Las variables ya
# definidas en el sistema tienen prioridad. En Docker las pasa docker-compose.yml.
load_dotenv(RAIZ.parent / ".env")

# Vercel define esta variable. Allí los archivos no se conservan y la IP del cliente
# llega de otra forma.
EN_VERCEL = bool(os.getenv("VERCEL"))

DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    if EN_VERCEL:
        raise RuntimeError("Falta DATABASE_URL: conecta una base de datos Postgres al proyecto")
    DATABASE_URL = f"sqlite:///{(RAIZ / 'olor_a_cafe.db').as_posix()}"
# La cookie de sesión solo viaja por HTTPS (los navegadores aceptan también
# http://localhost). COOKIE_SEGURA=0 lo desactiva, solo para pruebas en red local.
COOKIE_SEGURA = os.getenv("COOKIE_SEGURA", "1") != "0"
# Tamaño máximo del cuerpo de una petición, en bytes.
MAXIMO_CUERPO = 256 * 1024
DIAS_SESION = 7
# Colombia, que no cambia de hora: define cuándo empieza cada día en las ventas.
ZONA_HORARIA = timezone(timedelta(hours=-5))

# Tiempo para pagar un pedido. Después queda cancelado.
MINUTOS_PAGO = 15
# Tiempo estimado para alistar un pedido, desde que se paga.
MINUTOS_PREPARACION = 5

# Dirección pública del sitio, para los enlaces de los correos. No se toma de la
# petición: quien la falsificara podría desviar los enlaces a otro sitio.
# Vercel informa el dominio principal del proyecto.
_DOMINIO_VERCEL = os.getenv("VERCEL_PROJECT_PRODUCTION_URL")
SITIO_URL = (
    os.getenv("SITIO_URL")
    or (f"https://{_DOMINIO_VERCEL}" if _DOMINIO_VERCEL else "http://localhost:5173")
).rstrip("/")
MINUTOS_RECUPERACION = 30
# Sin servidor SMTP no hay recuperación de contraseña. Con "consola", los correos
# se muestran en la terminal del backend: solo para pruebas.
SMTP_SERVIDOR = os.getenv("SMTP_SERVIDOR", "").strip()
SMTP_PUERTO = int(os.getenv("SMTP_PUERTO") or 587)
SMTP_USUARIO = os.getenv("SMTP_USUARIO", "")
SMTP_CLAVE = os.getenv("SMTP_CLAVE", "")
SMTP_REMITENTE = os.getenv("SMTP_REMITENTE") or SMTP_USUARIO
