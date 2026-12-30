import os

# Antes de importar la aplicación: el .env local puede desactivarla.
os.environ["COOKIE_SEGURA"] = "1"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import crear_admin
from app.database import Base, crear_motor, obtener_db
from app.main import app
from app.models import Contacto, Dueno, Usuario
from app.seguridad import cifrar_contrasena
from app.semilla import cargar_productos

# Base de datos Postgres vacía para probar con ella en vez de SQLite. SE BORRA ENTERA.
POSTGRES = os.getenv("PRUEBAS_POSTGRES")


@pytest.fixture
def db():
    if POSTGRES:
        motor = crear_motor(POSTGRES)
        Base.metadata.drop_all(motor)
    else:
        motor = crear_motor("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(motor)
    with sessionmaker(motor)() as sesion:
        cargar_productos(sesion)
        yield sesion
    motor.dispose()


@pytest.fixture
def cliente(db):
    app.dependency_overrides[obtener_db] = lambda: db
    # Sin "with": así no se ejecuta el arranque ni se toca la base de datos real.
    # HTTPS porque la cookie de sesión es "Secure".
    yield TestClient(app, base_url="https://testserver")
    app.dependency_overrides.clear()


@pytest.fixture
def ana(cliente):
    """Cliente con la sesión de una usuaria sin permisos de administración."""
    datos = {"nombre": "Ana", "correo": "ana@cafe.co", "contrasena": "Secreta1!"}
    assert cliente.post("/api/auth/registro", json=datos).status_code == 201
    assert cliente.post("/api/auth/login", json=datos).status_code == 200
    # Obligatorio para pedir.
    telefono = {"telefono": "3001112233"}
    assert cliente.put("/api/cuenta/telefono", json=telefono).status_code == 200
    return cliente


@pytest.fixture
def admin(cliente, db):
    db.add(
        Usuario(
            nombre="Admin",
            correo="admin@cafe.co",
            contrasena=cifrar_contrasena("clave"),
            es_admin=True,
            contacto=Contacto(telefono="3004445566"),
        )
    )
    db.commit()
    r = cliente.post("/api/auth/login", json={"correo": "admin@cafe.co", "contrasena": "clave"})
    assert r.status_code == 200
    return cliente


@pytest.fixture
def dueno(admin, db):
    db.query(Usuario).filter_by(correo="admin@cafe.co").one().dueno = Dueno()
    db.commit()
    return admin


@pytest.fixture
def ejecutar_crear_admin(db, monkeypatch):
    def ejecutar(*argumentos, clave="NuevaClave1!"):
        monkeypatch.setattr(crear_admin, "motor", db.get_bind())
        monkeypatch.setattr(crear_admin, "SesionLocal", sessionmaker(db.get_bind()))
        monkeypatch.setattr(crear_admin, "getpass", clave if callable(clave) else lambda _: clave)
        monkeypatch.setattr("sys.argv", ["crear_admin", *argumentos])
        crear_admin.main()
        db.expire_all()

    return ejecutar
