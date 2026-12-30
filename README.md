# Olor a Café Gourmet

Sitio web de la cafetería: catálogo, carrito, pedidos, reseñas, cuentas de usuario, panel de administración y panel del dueño.

| Carpeta | Contenido |
| --- | --- |
| `frontend/` | Interfaz en React (Vite) |
| `backend/` | API en Python (FastAPI y SQLAlchemy) |

## Requisitos

Python 3.11 o superior y Node.js 22 o superior.

Con Docker solo hace falta Docker Desktop.

## Puesta en marcha con Docker

Con Docker Desktop abierto, desde la carpeta principal:

```powershell
docker compose up -d --build
docker compose exec backend python -m app.crear_admin correo@ejemplo.com --dueno
```

El sitio queda en http://localhost:8080 (para otro puerto, define la variable `PUERTO`). El segundo comando crea la cuenta del dueño y solo hace falta una vez.

- Detener: `docker compose down`. Los datos se conservan en el volumen `olor-a-cafe_datos`.
- **`docker compose down -v` borra la base de datos.**
- La base de datos de Docker es independiente de `backend/olor_a_cafe.db`.

## Puesta en marcha sin Docker (Windows, PowerShell)

Se necesitan dos terminales.

**1. Backend** (http://127.0.0.1:8000, documentación de la API en `/docs`)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m uvicorn app.main:app --reload
```

La primera vez crea la base de datos `backend/olor_a_cafe.db` y carga los productos.

**2. Frontend** (http://localhost:5173)

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

## Publicar en Vercel (demostración)

`vercel.json` publica el frontend y el backend en un mismo proyecto. Vercel no conserva archivos, así que los datos van en una base de datos Postgres, por ejemplo de Neon. Empieza solo con los productos iniciales: no copia las cuentas ni los pedidos locales.

Está publicado en https://olor-a-cafe.vercel.app, con una base de datos Neon (`olor-a-cafe-db`) que define `DATABASE_URL`. Desde la carpeta principal, después de `npx.cmd vercel login`:

```powershell
# Publicar los cambios
npx.cmd vercel --prod

# Crear la cuenta del dueño en el sitio publicado
$env:PYTHONPATH = "backend"
npx.cmd vercel env run -e production -- backend\.venv\Scripts\python -m app.crear_admin correo@ejemplo.com --dueno
```

Comparte el dominio principal del proyecto (`https://<proyecto>.vercel.app`): las direcciones de cada despliegue pueden pedir una cuenta de Vercel.

- `COOKIE_SEGURA=0` no debe definirse en Vercel. `SITIO_URL` solo hace falta con un dominio propio.
- Para recuperar contraseñas, añade las variables `SMTP_...` en la configuración del proyecto.
- El aviso «Demostración» sale por `VITE_DEMO=1`, en `vercel.json`.
- El plan gratuito de Vercel (Hobby) no permite uso comercial.

## Crear al dueño y a los administradores

La cuenta del dueño (superusuario) se crea una vez, desde `backend`:

```powershell
.venv\Scripts\python -m app.crear_admin correo@ejemplo.com --dueno
```

El dueño y los administradores entran por `/admin/login`, que no tiene registro. El dueño llega a su panel, `/dueno`:

- **Ventas**: ganancia del día, de la semana (desde el lunes) y del mes, gráfica de los últimos 30 días y productos más vendidos. La ganancia es el total de los pedidos pagados, sin descontar costos. Los que no se pagan solo se cuentan como «sin pagar». Los días empiezan a medianoche en Colombia.
- **Pedidos**: los mismos que ven los administradores en `/admin/pedidos`, su página principal. Arriba salen los pagados que faltan por entregar, con botones para marcarlos como «Listo» y «Entregado» («Deshacer» corrige un error); debajo, los demás de los 100 más recientes. Cada uno muestra el nombre y el teléfono del cliente, los productos, el estado y el total. El teléfono es el que cada cliente tiene en «Mi cuenta».
- **Personal**: registra administradores y les quita el acceso. Los administradores usan `/admin/pedidos` y `/admin/productos`, pero no pueden ver este panel.
- **Inventario**: hoja con todos los productos, que se puede ordenar, filtrar y descargar para Excel.

Sin `--dueno`, el mismo comando crea un administrador. Pide una contraseña nueva cada vez que da permisos, también cuando `--dueno` se aplica a quien ya es administrador, y si la cuenta no existe la crea. Si el correo ya está registrado, la convierte en administradora, reemplaza su contraseña y su nombre, borra su teléfono y cierra sus sesiones. Para cambiar la contraseña de quien ya es administrador, añade `--cambiar-clave`.

Las contraseñas deben tener al menos 8 caracteres, una mayúscula, un número y un carácter especial. Las cuentas anteriores a esta regla siguen funcionando. Con Docker, el comando empieza por `docker compose exec backend python -m app.crear_admin`.

## Recuperar la contraseña

«¿Olvidaste tu contraseña?» envía por correo un enlace que funciona una sola vez y vence en 30 minutos. Necesita una cuenta de correo que lo envíe:

1. Copia `.env.ejemplo` como `.env` en la carpeta principal y complétalo. El propio archivo explica cómo hacerlo con Gmail. Contiene una clave: no lo compartas.
2. Reinicia el backend, o ejecuta `docker compose up -d` si usas Docker.

Con `SMTP_SERVIDOR=consola` no se envía nada: el enlace aparece en la terminal del backend (`docker compose logs backend` con Docker). Sin configurar, el sitio avisa de que la recuperación no está disponible.

## Cuentas y pedidos

Sin iniciar sesión solo se puede mirar el sitio. Añadir al carrito, pedir, reseñar y marcar favoritos exige una cuenta.

Con la sesión iniciada, el icono de usuario abre un menú con «Mi cuenta» y «Cerrar sesión». En «Mi cuenta» (`/cuenta`) se cambian el nombre, el correo, el teléfono y la contraseña. Cambiar el correo o la contraseña pide la contraseña actual.

Para pedir hace falta un número telefónico: el carrito lo pide una vez y lo guarda en la cuenta. «Pedidos» (`/pedidos`) muestra el historial del cliente. «Pedir nuevamente» añade al carrito los productos de ese pedido, con los precios actuales, y avisa de los agotados. La campana (`/estado-pedido`) muestra el tiempo estimado de cada pedido, 5 minutos desde el pago (`MINUTOS_PREPARACION` en `backend/app/config.py`), y «¡Listo!» cuando el vendedor lo marca.

El carrito crea un pedido pendiente y abre la pasarela (`/pago/<número>`). Las existencias se descuentan al aprobarse el pago. Si se rechaza, se cancela o pasan 15 minutos, el pedido queda cancelado: no descuenta nada ni cuenta como venta.

**La pasarela es simulada y no cobra dinero**: cualquier cliente puede aprobar su propio pago. Antes de vender de verdad hay que conectar una real (Wompi, Mercado Pago, PayU...) en `backend/app/rutas/pedidos.py`. Tarjetas de prueba: `4242 4242 4242 4242` aprueba y `4000 0000 0000 0002` rechaza, con cualquier fecha futura y código.

## Pruebas

```powershell
cd backend
.venv\Scripts\python -m pytest
```

Con la variable `PRUEBAS_POSTGRES=postgresql://...` usan esa base de datos en vez de SQLite. **La borran entera**: usa una vacía.

## Configuración del backend

| Variable | Uso | Por defecto |
| --- | --- | --- |
| `DATABASE_URL` | Base de datos: SQLite o Postgres. Obligatoria en Vercel | SQLite en `backend/olor_a_cafe.db` |
| `DIRECCION` | Solo con Docker. Con `0.0.0.0`, el sitio se abre desde otros equipos de la red local, como un celular; necesita también `COOKIE_SEGURA=0` para iniciar sesión sin HTTPS | `127.0.0.1` |
| `COOKIE_SEGURA` | Con `0`, la cookie de sesión también viaja sin HTTPS. Solo para pruebas en red local | activada |
| `SITIO_URL` | Dirección pública del sitio, para el enlace del correo | `http://localhost:5173` (con Docker, `http://localhost:8080`) |
| `SMTP_SERVIDOR`, `SMTP_PUERTO`, `SMTP_USUARIO`, `SMTP_CLAVE`, `SMTP_REMITENTE` | Correo que envía los enlaces de recuperación | sin configurar; puerto 587 y el usuario como remitente |

Se pueden definir en `.env`, en la carpeta principal.

El sitio debe publicarse con HTTPS: sin él, no se puede iniciar sesión salvo en `localhost` (Safari tampoco lo permite ahí).

## Límites de uso

Por dirección IP: 10 registros por hora, 20 inicios de sesión por minuto, 10 pedidos, 30 pagos y 5 reseñas cada 10 minutos, y 10 solicitudes de recuperación por hora (3 para una misma cuenta, y 5 por cuenta entre todas las IP) y 20 cambios de correo o contraseña por hora. Además, 5 contraseñas incorrectas por IP y cuenta, o 50 por cuenta, la bloquean durante un máximo de 15 minutos. El límite de 50 no se aplica desde las IP donde esa cuenta inició sesión en los últimos 30 días. Cada cuenta puede escribir una reseña de cada producto. Se definen en `backend/app/limites.py` y en cada ruta, y se guardan en la base de datos. Cada periodo empieza con el primer uso.

Al abrir el sitio a la red local, Docker Desktop puede mostrar a nginx la misma IP para todos los equipos, que entonces comparten los límites. Es normal en pruebas; para usarlo de verdad, publica el sitio con HTTPS en un servidor Linux o en Vercel.

Si pones otro proxy delante de nginx (por ejemplo, para HTTPS), nginx verá la IP de ese proxy y todos los visitantes compartirán los límites. Configura `set_real_ip_from` y `real_ip_header` en `frontend/nginx.conf` con la dirección de ese proxy.

Para usar Postgres, define `DATABASE_URL=postgresql://usuario:clave@servidor/base`. La base de datos debe existir; las tablas se crean solas.
