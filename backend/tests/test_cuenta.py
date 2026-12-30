import pytest

from app import seguridad
from app.limites import CAMBIOS_EN_MI_CUENTA
from app.models import Contacto, Recuperacion, Usuario, ahora

ANA = {"nombre": "Ana", "correo": "ana@cafe.co", "contrasena": "Secreta1!"}
DATOS = {"nombre": "Ana", "correo": "ana@cafe.co", "telefono": ""}


def _login(cliente, correo=ANA["correo"], contrasena=ANA["contrasena"]):
    credenciales = {"correo": correo, "contrasena": contrasena}
    return cliente.post("/api/auth/login", json=credenciales).status_code


def test_editar_nombre_y_telefono(ana, db):
    assert ana.get("/api/auth/yo").json()["telefono"] == "3001112233"
    datos = {"nombre": "Ana Ruiz", "correo": "ANA@cafe.co", "telefono": "+57 310 123-4567"}
    assert ana.put("/api/cuenta", json=datos).json()["telefono"] == "+573101234567"
    assert ana.put("/api/cuenta", json=datos | {"telefono": "3000000000"}).status_code == 200
    yo = ana.get("/api/auth/yo").json()
    assert (yo["nombre"], yo["telefono"]) == ("Ana Ruiz", "3000000000")
    assert ana.put("/api/cuenta", json=DATOS).json()["telefono"] == ""
    assert db.query(Contacto).count() == 0


@pytest.mark.parametrize(
    "cambio", [{"telefono": "123"}, {"telefono": "llámame"}, {"nombre": " "}, {"correo": "ana"}]
)
def test_datos_no_validos(ana, cambio):
    assert ana.put("/api/cuenta", json=DATOS | cambio).status_code == 422


def test_cambiar_el_correo_exige_la_contrasena(ana, db):
    db.add(Recuperacion(token_hash="x", usuario_id=1, expira=ahora()))
    db.commit()
    datos = DATOS | {"correo": "nueva@cafe.co"}
    assert ana.put("/api/cuenta", json=datos).status_code == 400
    assert ana.put("/api/cuenta", json=datos | {"contrasena_actual": "mala"}).status_code == 400
    assert db.query(Recuperacion).count() == 1
    r = ana.put("/api/cuenta", json=datos | {"contrasena_actual": ANA["contrasena"]})
    assert r.json()["correo"] == "nueva@cafe.co"
    assert db.query(Recuperacion).count() == 0
    assert (_login(ana), _login(ana, "nueva@cafe.co")) == (401, 200)


@pytest.mark.parametrize("telefono", ["", "3101234567"])
def test_correo_de_otra_cuenta(ana, telefono):
    ana.put("/api/cuenta", json=DATOS | {"telefono": telefono})
    ana.post("/api/auth/registro", json=ANA | {"correo": "eva@cafe.co"})
    datos = {"nombre": "Otra", "correo": "eva@cafe.co", "contrasena_actual": ANA["contrasena"]}
    datos = DATOS | datos | {"telefono": telefono}
    assert ana.put("/api/cuenta", json=datos).status_code == 409
    # No se guarda nada a medias.
    yo = ana.get("/api/auth/yo").json()
    assert (yo["nombre"], yo["correo"]) == ("Ana", "ana@cafe.co")


def test_cambiar_la_contrasena(ana):
    otra_sesion = ana.cookies["sesion"]
    ana.cookies.clear()
    _login(ana)
    esta_sesion = ana.cookies["sesion"]
    cambiar = lambda actual, nueva: ana.put(
        "/api/cuenta/contrasena", json={"contrasena_actual": actual, "contrasena": nueva}
    ).status_code
    assert cambiar("mala", "Distinta1!") == 400
    assert cambiar(ANA["contrasena"], "debil") == 422
    assert cambiar(ANA["contrasena"], "Distinta1!") == 204
    # Sigue abierta esta sesión, con otra cookie, y se cierran las demás.
    assert ana.cookies["sesion"] != esta_sesion
    assert ana.get("/api/auth/yo").json()["nombre"] == "Ana"
    for cerrada in (esta_sesion, otra_sesion):
        ana.cookies.clear()
        ana.cookies.set("sesion", cerrada)
        assert ana.get("/api/auth/yo").json() is None
    ana.cookies.clear()
    assert (_login(ana), _login(ana, contrasena="Distinta1!")) == (401, 200)


def test_no_se_puede_adivinar_la_contrasena(ana):
    datos = {"contrasena_actual": "mala", "contrasena": "Distinta1!"}
    codigos = [ana.put("/api/cuenta/contrasena", json=datos).status_code for _ in range(6)]
    assert codigos == [400] * 5 + [429]
    # Una sesión robada no impide cambiar la contraseña desde otra.
    ana.cookies.clear()
    _login(ana)
    datos["contrasena_actual"] = ANA["contrasena"]
    assert ana.put("/api/cuenta/contrasena", json=datos).status_code == 204


@pytest.mark.parametrize(
    "ruta,datos",
    [
        ("", DATOS | {"correo": "atacante@cafe.co"}),
        ("/contrasena", {"contrasena": "Distinta1!"}),
    ],
)
def test_contrasena_cambiada_mientras_se_comprueba(ana, db, monkeypatch, ruta, datos):
    original = seguridad.verificar_contrasena
    recuperada = seguridad.cifrar_contrasena("Recuperada1!")

    def verificar_y_cambiar(contrasena, guardada):
        correcta = original(contrasena, guardada)
        db.query(Usuario).update({"contrasena": recuperada})
        db.commit()
        return correcta

    monkeypatch.setattr("app.rutas.cuenta.verificar_contrasena", verificar_y_cambiar)
    datos = datos | {"contrasena_actual": ANA["contrasena"]}
    assert ana.put(f"/api/cuenta{ruta}", json=datos).status_code == 409
    db.expire_all()
    usuario = db.query(Usuario).one()
    assert (usuario.correo, usuario.contrasena) == (ANA["correo"], recuperada)


def test_acertar_la_contrasena_tambien_tiene_limite(ana, monkeypatch):
    monkeypatch.setattr(CAMBIOS_EN_MI_CUENTA, "maximo", 2)
    ana.post("/api/auth/registro", json=ANA | {"correo": "eva@cafe.co"})
    datos = DATOS | {"correo": "eva@cafe.co", "contrasena_actual": ANA["contrasena"]}
    codigos = [ana.put("/api/cuenta", json=datos).status_code for _ in range(3)]
    assert codigos == [409, 409, 429]
    # Los demás datos se pueden seguir cambiando.
    assert ana.put("/api/cuenta", json=DATOS).status_code == 200


def test_exige_sesion_y_no_da_permisos(ana, db):
    ana.put("/api/cuenta", json=DATOS | {"es_admin": True, "id": 99})
    assert not db.query(Usuario).one().es_admin
    ana.cookies.clear()
    assert ana.put("/api/cuenta", json=DATOS).status_code == 401
    cambio = {"contrasena_actual": "x", "contrasena": "Distinta1!"}
    assert ana.put("/api/cuenta/contrasena", json=cambio).status_code in (401, 422)
