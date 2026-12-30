from datetime import timedelta

from app.config import MINUTOS_PREPARACION
from app.models import Pago, Pedido, Usuario

LUIS = {"nombre": "Luis", "correo": "luis@cafe.co", "contrasena": "Secreta1!"}
LOGIN_ADMIN = {"correo": "admin@cafe.co", "contrasena": "clave"}
PEDIDO = {"lineas": [{"producto_id": 1, "cantidad": 2}]}


def _pagar(cliente, pedido):
    pago = {"metodo": "pse", "aprobado": True}
    return cliente.post(f"/api/pedidos/{pedido['id']}/pago", json=pago).json()


def test_el_telefono_es_obligatorio_para_pedir(cliente, db):
    cliente.post("/api/auth/registro", json=LUIS)
    cliente.post("/api/auth/login", json=LUIS)
    r = cliente.post("/api/pedidos", json=PEDIDO)
    assert r.status_code == 400 and "telefónico" in r.json()["detail"]
    assert db.query(Pedido).count() == 0

    guardar = lambda telefono: cliente.put("/api/cuenta/telefono", json={"telefono": telefono})
    for malo in ("", "   ", "123"):
        assert guardar(malo).status_code == 422
    assert guardar("310 123 4567").json()["telefono"] == "3101234567"
    assert cliente.post("/api/pedidos", json=PEDIDO).status_code == 201


def test_el_tiempo_para_recoger_cuenta_desde_el_pago(ana, db):
    pedido = ana.post("/api/pedidos", json=PEDIDO).json()
    assert pedido["segundos_para_recoger"] is None
    total = MINUTOS_PREPARACION * 60
    assert total - 30 < _pagar(ana, pedido)["segundos_para_recoger"] <= total

    faltan = lambda: ana.get("/api/pedidos").json()[0]["segundos_para_recoger"]
    # Al volver a consultar sigue corriendo, no empieza de nuevo.
    db.query(Pago).one().creado -= timedelta(minutes=2)
    db.commit()
    assert total - 150 < faltan() <= total - 120
    db.query(Pago).one().creado -= timedelta(minutes=MINUTOS_PREPARACION)
    db.commit()
    assert faltan() < 0


def test_historial_del_cliente(ana):
    assert ana.get("/api/pedidos").json() == []
    primero = _pagar(ana, ana.post("/api/pedidos", json=PEDIDO).json())
    segundo = ana.post("/api/pedidos", json=PEDIDO).json()
    r = ana.get("/api/pedidos").json()
    assert [(p["id"], p["estado"]) for p in r] == [
        (segundo["id"], "pendiente"),
        (primero["id"], "pagado"),
    ]
    assert r[0]["creado"].endswith("Z")
    assert (r[0]["lineas"][0]["producto_id"], r[0]["lineas"][0]["cantidad"]) == (1, 2)
    ana.cookies.clear()
    assert ana.get("/api/pedidos").status_code == 401


def test_el_panel_es_solo_para_administradores(ana):
    assert ana.get("/api/pedidos/todos").status_code == 403
    ana.cookies.clear()
    assert ana.get("/api/pedidos/todos").status_code == 401


def test_panel_con_los_datos_del_cliente(admin, db):
    assert admin.get("/api/pedidos/todos").json() == []
    admin.post("/api/auth/registro", json=LUIS)
    admin.post("/api/auth/login", json=LUIS)
    admin.put("/api/cuenta/telefono", json={"telefono": "3101234567"})
    primero = admin.post("/api/pedidos", json=PEDIDO).json()
    _pagar(admin, primero)
    segundo = admin.post("/api/pedidos", json=PEDIDO).json()

    admin.post("/api/auth/login", json=LOGIN_ADMIN)
    r = admin.get("/api/pedidos/todos").json()
    assert [(p["id"], p["estado"]) for p in r] == [
        (segundo["id"], "pendiente"),
        (primero["id"], "pagado"),
    ]
    assert r[0]["cliente"] == {"nombre": "Luis", "telefono": "3101234567"}
    assert r[0]["creado"].endswith("Z")
    assert r[0]["total"] == segundo["total"] and r[0]["lineas"] == segundo["lineas"]

    # Quien borró su teléfono después, y los pedidos sin cuenta.
    db.query(Usuario).filter_by(correo=LUIS["correo"]).one().contacto = None
    db.query(Pedido).filter_by(id=primero["id"]).update({"usuario_id": None})
    db.commit()
    r = admin.get("/api/pedidos/todos").json()
    assert r[0]["cliente"]["telefono"] == "" and r[1]["cliente"] is None


def _pedido_pagado_de_luis(cliente):
    cliente.post("/api/auth/registro", json=LUIS)
    cliente.post("/api/auth/login", json=LUIS)
    cliente.put("/api/cuenta/telefono", json={"telefono": "3101234567"})
    pedido = cliente.post("/api/pedidos", json=PEDIDO).json()
    _pagar(cliente, pedido)
    return pedido


def _marcar(cliente, pedido, anterior, estado):
    cambio = {"anterior": anterior, "estado": estado}
    return cliente.put(f"/api/pedidos/{pedido['id']}/estado", json=cambio)


def test_el_vendedor_marca_listo_y_entregado(admin):
    pedido = _pedido_pagado_de_luis(admin)
    assert _marcar(admin, pedido, "pagado", "listo").status_code == 403

    def lo_que_ve_luis():
        admin.post("/api/auth/login", json=LUIS)
        r = admin.get("/api/pedidos").json()[0]
        admin.post("/api/auth/login", json=LOGIN_ADMIN)
        return r["estado"], r["segundos_para_recoger"] is None

    admin.post("/api/auth/login", json=LOGIN_ADMIN)
    assert lo_que_ve_luis() == ("pagado", False)
    for anterior, estado in [
        ("pagado", "listo"),
        ("listo", "entregado"),
        # Para corregir una marca por error.
        ("entregado", "listo"),
        ("listo", "pagado"),
    ]:
        r = _marcar(admin, pedido, anterior, estado)
        assert r.status_code == 200 and r.json()["estado"] == estado
        assert lo_que_ve_luis() == (estado, estado != "pagado")


def test_no_se_marca_un_pedido_que_ya_cambio_o_sin_pagar(admin):
    pedido = _pedido_pagado_de_luis(admin)
    sin_pagar = admin.post("/api/pedidos", json=PEDIDO).json()
    admin.post("/api/auth/login", json=LOGIN_ADMIN)
    _marcar(admin, pedido, "pagado", "listo")
    _marcar(admin, pedido, "listo", "entregado")
    # Otro vendedor con la pantalla atrasada.
    assert _marcar(admin, pedido, "pagado", "listo").status_code == 409
    assert _marcar(admin, sin_pagar, "pagado", "listo").status_code == 409
    assert _marcar(admin, sin_pagar, "pendiente", "listo").status_code == 422
    assert _marcar(admin, {"id": 999}, "pagado", "listo").status_code == 404
    admin.cookies.clear()
    assert _marcar(admin, pedido, "entregado", "listo").status_code == 401


def test_un_pedido_entregado_sigue_pagado(admin):
    pedido = _pedido_pagado_de_luis(admin)
    admin.post("/api/auth/login", json=LOGIN_ADMIN)
    _marcar(admin, pedido, "pagado", "listo")
    _marcar(admin, pedido, "listo", "entregado")
    admin.post("/api/auth/login", json=LUIS)
    assert admin.post(f"/api/pedidos/{pedido['id']}/cancelar").status_code == 409
    pago = {"metodo": "pse", "aprobado": True}
    assert admin.post(f"/api/pedidos/{pedido['id']}/pago", json=pago).status_code == 409


def test_el_panel_no_pierde_pedidos_sin_entregar(admin, monkeypatch):
    monkeypatch.setattr("app.rutas.pedidos.MAXIMO_EN_EL_PANEL", 1)
    pedido = _pedido_pagado_de_luis(admin)
    ultimo = admin.post("/api/pedidos", json=PEDIDO).json()
    admin.post("/api/auth/login", json=LOGIN_ADMIN)
    ids = lambda: [p["id"] for p in admin.get("/api/pedidos/todos").json()]
    assert ids() == [ultimo["id"], pedido["id"]]
    _marcar(admin, pedido, "pagado", "listo")
    assert ids() == [ultimo["id"], pedido["id"]]
    _marcar(admin, pedido, "listo", "entregado")
    assert ids() == [ultimo["id"]]
