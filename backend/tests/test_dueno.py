from datetime import datetime

import pytest

from app import seguridad
from app.models import Contacto, Dueno, LineaPedido, Pago, Pedido, Usuario
from app.rutas import dueno as ruta

LUIS = {"nombre": "Luis", "correo": "luis@cafe.co", "contrasena": "Secreta1!"}
LOGIN_DUENO = {"correo": "admin@cafe.co", "contrasena": "clave"}


@pytest.mark.parametrize(
    "metodo,ruta_api",
    [
        ("GET", "/personal"),
        ("POST", "/personal"),
        ("DELETE", "/personal/1"),
        ("GET", "/ventas"),
    ],
)
def test_solo_el_dueno_entra(cliente, admin, metodo, ruta_api):
    pedir = lambda: cliente.request(metodo, f"/api/dueno{ruta_api}", json=LUIS).status_code
    assert pedir() == 403  # administrador
    cliente.post("/api/auth/logout")
    assert pedir() == 401


def test_registrar_y_quitar_personal(dueno, db):
    creado = dueno.post("/api/dueno/personal", json=LUIS)
    assert creado.status_code == 201
    assert (creado.json()["es_admin"], creado.json()["es_dueno"]) == (True, False)
    assert "contrasena" not in creado.json()
    assert [p["nombre"] for p in dueno.get("/api/dueno/personal").json()] == ["Admin", "Luis"]
    assert dueno.post("/api/dueno/personal", json=LUIS).status_code == 400

    entrar = lambda: dueno.post("/api/auth/login", json=LUIS | {"solo_admin": True}).status_code
    assert entrar() == 200
    sesion_de_luis = dueno.cookies["sesion"]
    assert dueno.get("/api/dueno/ventas").status_code == 403

    dueno.post("/api/auth/login", json=LOGIN_DUENO)
    assert dueno.delete(f"/api/dueno/personal/{creado.json()['id']}").status_code == 204
    assert len(dueno.get("/api/dueno/personal").json()) == 1
    assert entrar() == 403
    dueno.cookies.clear()
    dueno.cookies.set("sesion", sesion_de_luis)
    assert dueno.get("/api/auth/yo").json() is None


def test_personal_con_contrasena_debil(dueno):
    r = dueno.post("/api/dueno/personal", json=LUIS | {"contrasena": "debil"})
    assert r.status_code == 422


def test_convertir_a_un_cliente_exige_confirmar(dueno, db):
    dueno.post("/api/auth/registro", json=LUIS)
    datos = LUIS | {"nombre": "Luis Pérez", "contrasena": "Distinta1!"}
    assert dueno.post("/api/dueno/personal", json=datos).status_code == 409
    assert not db.query(Usuario).filter_by(correo=LUIS["correo"]).one().es_admin

    r = dueno.post("/api/dueno/personal", json=datos | {"convertir": True})
    assert r.status_code == 201 and r.json()["nombre"] == "Luis Pérez"
    # La contraseña que puso quien registró la cuenta deja de servir.
    assert dueno.post("/api/auth/login", json=LUIS).status_code == 401


def test_convertir_una_cuenta_que_cambia_de_correo(dueno, db, monkeypatch):
    dueno.post("/api/auth/registro", json=LUIS)
    original = seguridad.cifrar_contrasena

    def cifrar_y_cambiar(contrasena):
        db.query(Usuario).filter_by(correo=LUIS["correo"]).update({"correo": "atacante@cafe.co"})
        db.commit()
        return original(contrasena)

    monkeypatch.setattr(seguridad, "cifrar_contrasena", cifrar_y_cambiar)
    r = dueno.post("/api/dueno/personal", json=LUIS | {"convertir": True})
    assert r.status_code == 409
    db.expire_all()
    assert not db.query(Usuario).filter_by(correo="atacante@cafe.co").one().es_admin


def test_convertir_no_conserva_el_telefono(dueno, db):
    luis = dueno.post("/api/auth/registro", json=LUIS).json()["id"]
    db.add(Contacto(usuario_id=luis, telefono="3000000000"))
    db.commit()
    assert dueno.post("/api/dueno/personal", json=LUIS | {"convertir": True}).status_code == 201
    db.expire_all()
    assert db.get(Contacto, luis) is None


def test_no_se_quita_al_dueno_ni_a_clientes(dueno, db):
    propio = dueno.get("/api/auth/yo").json()["id"]
    assert dueno.delete(f"/api/dueno/personal/{propio}").status_code == 400
    cliente = dueno.post("/api/auth/registro", json=LUIS).json()["id"]
    assert dueno.delete(f"/api/dueno/personal/{cliente}").status_code == 404
    assert db.query(Dueno).count() == 1


def test_resumen_de_ventas(dueno, db, monkeypatch):
    # Miércoles 18 de marzo de 2026, 9 p. m. en Colombia; en UTC ya es jueves.
    monkeypatch.setattr(ruta, "ahora", lambda: datetime(2026, 3, 19, 2))

    def vender(creado, *lineas, pago=True):
        db.add(
            Pedido(
                creado=creado,
                # None: sin pagar. False: rechazado.
                pago=pago if pago is None else Pago(aprobado=pago, referencia="x", creado=creado),
                total=sum(precio * n for _, _, precio, n in lineas),
                lineas=[
                    LineaPedido(producto_id=i, nombre=nombre, precio=precio, cantidad=n)
                    for i, nombre, precio, n in lineas
                ],
            )
        )
        db.flush()

    vender(datetime(2026, 2, 17, 12), (1, "Té", 1, 1))  # fuera de la gráfica
    vender(datetime(2026, 3, 1, 4, 59), (1, "Té", 10, 1))  # 28 de febrero en Colombia
    vender(datetime(2026, 3, 1, 5), (1, "Té viejo", 100, 2), (None, "Torta", 50, 9))
    vender(datetime(2026, 3, 16, 5), (2, "Café", 1000, 3))  # lunes a medianoche
    vender(datetime(2026, 3, 18, 4, 59), (2, "Café", 1000, 1))  # martes
    vender(datetime(2026, 3, 18, 5), (1, "Té nuevo", 200, 5))  # miércoles
    vender(datetime(2026, 3, 19, 1), (2, "Café", 7, 1), pago=False)
    vender(datetime(2026, 3, 18, 4), (2, "Café", 7, 1), pago=None)  # venció el martes
    vender(datetime(2026, 3, 19, 1, 55), (2, "Café", 7, 1), pago=None)  # aún se puede pagar
    db.commit()

    r = dueno.get("/api/dueno/ventas").json()
    assert {p: (r[p]["total"], r[p]["pedidos"]) for p in ("dia", "semana", "mes")} == {
        "dia": (1000, 1),
        "semana": (5000, 3),
        "mes": (5650, 4),
    }
    assert [r[p]["cancelados"] for p in ("dia", "semana", "mes")] == [1, 2, 2]
    assert r["dia"]["mas_vendidos"] == [{"nombre": "Té nuevo", "unidades": 5, "total": 1000}]
    # El producto renombrado cuenta una sola vez, y el eliminado se conserva.
    assert [(v["nombre"], v["unidades"], v["total"]) for v in r["mes"]["mas_vendidos"]] == [
        ("Torta", 9, 450),
        ("Té nuevo", 7, 1200),
        ("Café", 4, 4000),
    ]
    dias = {d["fecha"]: d["total"] for d in r["por_dia"]}
    assert len(dias) == 30 and list(dias)[0] == "2026-02-17" and list(dias)[-1] == "2026-03-18"
    assert (dias["2026-02-17"], dias["2026-02-28"], dias["2026-03-01"]) == (1, 10, 650)
    assert (dias["2026-03-17"], dias["2026-03-18"]) == (1000, 1000)


def test_un_pedido_pagado_aparece_en_las_ventas(dueno):
    producto = dueno.get("/api/productos").json()[0]
    linea = {"producto_id": producto["id"], "cantidad": 2}
    pedido = dueno.post("/api/pedidos", json={"lineas": [linea]}).json()
    total = pedido["total"]
    assert dueno.get("/api/dueno/ventas").json()["dia"]["total"] == 0
    pago = {"metodo": "pse", "aprobado": True}
    assert dueno.post(f"/api/pedidos/{pedido['id']}/pago", json=pago).status_code == 200
    r = dueno.get("/api/dueno/ventas").json()
    assert r["dia"]["total"] == r["por_dia"][-1]["total"] == total
    assert r["dia"]["mas_vendidos"][0]["unidades"] == 2


def test_ventas_vacias(dueno):
    r = dueno.get("/api/dueno/ventas").json()
    assert r["mes"] == {"total": 0, "pedidos": 0, "cancelados": 0, "mas_vendidos": []}


def test_crear_dueno_desde_la_terminal(dueno, db, ejecutar_crear_admin):
    # Un administrador que ya existe pasa a ser dueño con otra contraseña: pudo poner en
    # su cuenta el correo del futuro dueño.
    db.query(Dueno).delete()
    db.commit()
    ejecutar_crear_admin("admin@cafe.co", "--dueno")
    assert dueno.get("/api/auth/yo").json() is None
    assert dueno.post("/api/auth/login", json=LOGIN_DUENO).status_code == 401
    ejecutar_crear_admin("admin@cafe.co", "--dueno", clave="Ignorada1!")  # repetirlo no falla
    r = dueno.post("/api/auth/login", json=LOGIN_DUENO | {"contrasena": "NuevaClave1!"})
    assert r.json()["es_admin"] and r.json()["es_dueno"]

    ejecutar_crear_admin("nuevo@cafe.co", "--dueno")
    assert db.query(Dueno).count() == 2
    ejecutar_crear_admin("otro@cafe.co")
    assert db.query(Dueno).count() == 2
