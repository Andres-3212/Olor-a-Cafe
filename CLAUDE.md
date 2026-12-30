# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Website for the coffee shop "Olor a Café Gourmet": a React SPA (`frontend/`) and a FastAPI JSON API (`backend/`). The original HTML/PHP site ("legacy"), the visual reference, is outside this repository (its local path is in `CLAUDE.local.md`, which is not committed); don't develop there. The repository is public: never commit `.env`, databases, or personal data. UI text, identifiers, and comments are in Spanish.

The React UI must look the same as the legacy pages, except for the stock line on product cards ("Disponibles: 98"). It was checked by pixel comparison at 1366, 900, and 390 px, before that line was added. The "Informacion" page was removed at the user's request (the original is `indexInfo.html` in the legacy folder). `/dueno` has no legacy version, and `/pago` replaced the legacy QR page.

## Commands

Backend, from `backend/` (virtualenv in `.venv`, Windows paths):

```
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m uvicorn app.main:app --reload
.venv\Scripts\python -m pytest
.venv\Scripts\python -m pytest tests/test_api.py::test_resenas
.venv\Scripts\python -m app.crear_admin correo@ejemplo.com [--dueno]
```

Frontend, from `frontend/`: `npm run dev`, `npm run build`, `npm run preview`. There is no frontend linter or test suite.

Vite proxies `/api` to `http://127.0.0.1:8000` (override with `BACKEND_URL`), so the browser sees one origin and there is no CORS setup. The Docker setup does the same with nginx.

Docker, from the root: `docker compose up -d --build` serves the site at http://localhost:8080 (`PUERTO` overrides). It listens on localhost only; the user's `.env` sets `DIRECCION=0.0.0.0` and `COOKIE_SEGURA=0` to open it to the local network for testing on a phone. nginx (`frontend/nginx.conf`) serves the build, proxies `/api` to the backend, and falls back to `index.html`. SQLite lives in the `datos` volume, separate from the local `backend/olor_a_cafe.db`; `down -v` deletes it. To test without touching the user's data, use another project name and port: `PUERTO=8090 docker compose -p prueba up -d --build --wait`.

Vercel (public demo): `vercel.json` defines two services, `frontend` and `backend`, in one project; the `/api` prefix reaches the backend unchanged. It needs Postgres (`DATABASE_URL`, e.g. Neon) and `config.py` fails at startup without it when `VERCEL` is set. `VITE_DEMO=1`, set only there, shows `AvisoDemo.jsx`. Docker and local development keep using SQLite, so changes must work on both: `PRUEBAS_POSTGRES=postgresql://...` runs the tests on Postgres and wipes that database.

## Architecture

**Per-page CSS.** The files in `frontend/src/estilos/` come from the legacy site and conflict with each other (`.container`, `.card`, `.btn`, bare `h3`). Never import them globally. Each page imports its sheets with `?inline` and passes them to `usarEstilos`, which adds them on mount and removes them on unmount. Order matters and matches the legacy `<link>` order. Avoid unitless lengths such as `margin: 10;`: browsers ignore them, but the CSS minifier turns them into `10px`. `movil.css` goes last on the pages with the site header and holds the fixes for screens up to 992px, where the UI no longer matches the legacy pages (their fixed header covered the title).

**Menu pages.** One component, `paginas/Menu.jsx`, renders every `/menu/:pagina`. Static content (hero, last nav link, pagination) is in `datos/paginasMenu.jsx`; products come from `GET /api/menu/{pagina}`. The slug is shared by the route, that config, and the `posiciones.pagina` column. The home page uses the slugs `populares` and `temporada`. `usarProductos` polls every 30 s (`INTERVALO`, to save Vercel quota) while the tab is visible, so admin changes show up without a reload.

**Products and positions.** A `Producto` appears on a page through `Posicion` rows (page + order), so it can be on several pages, twice on one, or on none (admin only). Products created in the admin go to the end of the page set by `PAGINA_POR_CATEGORIA` in `rutas/productos.py`; changing the category moves them. `presentacion` ("12oz") is the short menu text and isn't editable in the admin form; `descripcion` is only shown in the admin.

**Prices** are integer Colombian pesos. Orders don't touch stock; an approved payment reduces the product's `cantidad` with a conditional UPDATE, so simultaneous payments can't oversell. `PUT /api/productos/{id}` keeps the stock when `cantidad` is omitted, and the admin form omits it unless it was edited, so that editing a price doesn't undo recent orders. Orders send only product IDs and quantities; the server computes prices and stores a copy of name and price in each order line.

**Payments** (`rutas/pedidos.py`, `paginas/Pago.jsx`). Simulated gateway: the browser sends `aprobado`, so it must not be used to sell for real. It accepts only the test cards and never sends card data. The final result is a row in `pagos` (a table, so existing databases need no schema change); `Pedido.estado` is derived from it: no row means `pendiente` for `MINUTOS_PAGO`, then `cancelado`. To check for payment use `pago.aprobado`, not `estado == "pagado"`: paid orders move on to `listo` and `entregado`. A rejected order can't be paid again; the cart is kept until approval, so retrying creates a new order.

**Orders.** Ordering requires a phone in the account (enforced in `registrar`); `Carrito.jsx` asks for it when missing. `GET /api/pedidos` is the customer's own history (`/pedidos`, and the bell at `/estado-pedido`); `GET /api/pedidos/todos` requires an admin and feeds `PanelPedidos.jsx`, shared by `/admin/pedidos` and `/dueno/pedidos`. It shows the customer's current name and phone, not a copy. It is the admins' landing page (`/admin` redirects to it; products are at `/admin/productos`). Sellers mark paid orders with `PUT /api/pedidos/{id}/estado`, which sends the state they saw and gets a 409 if it changed; the marks are rows in `preparaciones`. The bell's countdown is an estimate derived from the payment time plus `MINUTOS_PREPARACION`, so it survives reloads; only the seller's mark makes it say "¡Listo!". "Pedir nuevamente" fills the cart (`repetir`), it doesn't create an order.

**Auth.** Opaque token in an HttpOnly cookie, stored hashed in `sesiones`; passwords use scrypt. Product writes require `requerir_admin`; `RutaProtegida` in the frontend is only for navigation. Orders and reviews require a session (`requerir_usuario`); visitors can only browse. In the frontend, `usarExigirSesion` guards those actions, plus the cart and favourites, and sends visitors to `/login`, which returns them to the page they came from. `/admin/login` has no sign-up and sends `solo_admin`, which rejects other accounts; admins are assigned by the owner in `/dueno/personal` or with `crear_admin`; both use `asignar_admin`, which updates only if the account still has the expected email. Granting any permission always sets a new password and closes the sessions. The session cookie is `Secure` unless `COOKIE_SEGURA=0`.

**Owner panel** (`/dueno/:panel`, `rutas/dueno.py`). The owner is an admin with a row in `duenos`, created only with `crear_admin --dueno`; it is a table so that existing databases need no schema change. Every `/api/dueno` route requires `requerir_dueno`. "Ganancia" is the sum of paid order totals, by payment date: there is no cost data. Dates are stored in UTC and grouped by day in `ZONA_HORARIA` (Colombia). Sales are grouped by `producto_id`, so a renamed product counts once.

**My account** (`/cuenta`, `rutas/cuenta.py`). Works for every role. Changing the email or password requires the current password; a password change closes the other sessions and replaces the current token. Both writes require that the password hash that was verified is still the stored one. The phone is in `contactos` (a table, so existing databases need no schema change). `MenuUsuario.jsx` is the header dropdown; without a session the icon links to `/login`.

**Password recovery** (`rutas/recuperacion.py`, `correo.py`). Single-use, 30-minute links, stored hashed in `recuperaciones`. The account lookup and the email run after the response, so it doesn't reveal which emails exist. Links use `SITIO_URL`, never the request's Host. Without `SMTP_SERVIDOR` the endpoint returns 503; `SMTP_SERVIDOR=consola` prints emails to the terminal. Settings come from `.env` in the root, read by `config.py` and by Compose. The login pages share `componentes/Acceso.jsx`.

**Passwords.** The strength rules apply when a password is set (`ContrasenaNueva`: sign-up, recovery, and `crear_admin`), never at login, so older accounts keep working. The same rules are repeated in `componentes/Acceso.jsx`.

**Rate limits** (`limites.py`) are rows in `intentos`, counted with an atomic upsert, so they hold across Vercel instances. `consumir` and `olvidar` commit the session, which expires loaded objects: read what must not change (such as the verified password hash) before calling them. The per-account login limit is skipped from IPs where that account logged in before (`IP_CONOCIDA`), so others can't lock it out. The client IP comes from `X-Forwarded-For`, which Vercel overwrites. In Docker nginx overwrites `X-Forwarded-For` and uvicorn trusts it, so port 8000 must not be published in Docker.

**Reviews.** One per product and account; the author is a row in `autores_resena` (a table, so existing databases need no schema change).

**Cart and favourites** are kept in localStorage per account (`usarListaGuardada.js`), so they disappear on logout.

**Database.** Tables are created and seeded from `app/datos/productos.json` at startup (`semilla.preparar`, under an advisory lock on Postgres), only when `productos` is empty. There are no migrations: a model change needs a manual schema change or deleting the local `olor_a_cafe.db`.
