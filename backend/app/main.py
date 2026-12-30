from contextlib import asynccontextmanager

from fastapi import FastAPI

from .config import MAXIMO_CUERPO
from .database import motor
from .rutas import autenticacion, cuenta, dueno, pedidos, productos, recuperacion, resenas
from .semilla import preparar


@asynccontextmanager
async def al_iniciar(_: FastAPI):
    preparar(motor)
    yield


app = FastAPI(title="Olor a Café Gourmet", lifespan=al_iniciar, max_body_size=MAXIMO_CUERPO)
for modulo in (autenticacion, recuperacion, cuenta, productos, pedidos, resenas, dueno):
    app.include_router(modulo.router)
