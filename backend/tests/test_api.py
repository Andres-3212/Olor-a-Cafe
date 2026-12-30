import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import sessionmaker

from app import config, limites, seguridad
from app.config import MAXIMO_CUERPO
from app.database import Base, crear_motor
from app.limites import Limite
from app.models import AutorResena, Contacto, Intento, LineaPedido, Pago, Pedido, Producto, Recuperacion, Sesion, Usuario, ahora
from app.rutas.pedidos import pagar as pagar_pedido
from app.rutas.pedidos import registrar as registrar_pedido
from app.schemas import PagoEntrada, PedidoEntrada
from app.semilla import ARCHIVO, preparar

from .conftest import POSTGRES

ANA = {"nombre": "Ana", "correo": "ana@cafe.co", "contrasena": "Secreta1!"}
NUEVO = {
    "nombre": "Mocca",
    "descripcion": "Café con chocolate",
    "precio": 7000,
    "cantidad": 10,
    "categoria": "BEBIDAS CALIENTES",
    "imagen": "https://ejemplo.com/mocca.jpg",
}


def test_registro_login_y_logout(cliente, db):
    assert cliente.post("/api/auth/registro", json=ANA).status_code == 201
    assert "Secreta1!" not in db.query(Usuario).one().contrasena
    assert cliente.get("/api/auth/yo").json() is None

    credenciales = {"correo": " ANA@cafe.co", "contrasena": "Secreta1!"}
    r = cliente.post("/api/auth/login", json=credenciales)
    assert "httponly" in r.headers["set-cookie"].lower()
    assert "contrasena" not in r.json()
    assert cliente.get("/api/auth/yo").json()["nombre"] == "Ana"

    token = cliente.cookies["sesion"]
    cliente.post("/api/auth/logout")
    # La sesión se invalida en el servidor, no solo en el navegador.
    cliente.cookies.set("sesion", token)
    assert cliente.get("/api/auth/yo").json() is None


def test_correo_repetido(cliente):
    cliente.post("/api/auth/registro", json=ANA)
    assert cliente.post("/api/auth/registro", json=ANA).status_code == 409


@pytest.mark.parametrize(
    "correo,contrasena",
    [("ana@cafe.co", "otra"), ("nadie@cafe.co", "Secreta1!"), ("ana@cafe.co", "' OR '1'='1")],
)
def test_login_incorrecto(cliente, correo, contrasena):
    cliente.post("/api/auth/registro", json=ANA)
    r = cliente.post("/api/auth/login", json={"correo": correo, "contrasena": contrasena})
    assert r.status_code == 401


def test_no_se_puede_registrar_como_admin(cliente):
    r = cliente.post("/api/auth/registro", json=ANA | {"es_admin": True})
    assert r.json()["es_admin"] is False


@pytest.mark.parametrize(
    "pagina,cantidad",
    [
        ("bebidas-frias-1", 20),
        ("bebidas-frias-2", 20),
        ("bebidas-frias-3", 17),
        ("paquetes", 24),
        ("comida-de-la-casa", 20),
        ("comida-de-la-casa-2", 8),
        ("bebidas-calientes", 20),
        ("populares", 7),
        ("temporada", 4),
    ],
)
def test_menu_completo(cliente, pagina, cantidad):
    assert len(cliente.get(f"/api/menu/{pagina}").json()) == cantidad


def test_solo_admin_modifica_productos(cliente):
    assert cliente.post("/api/productos", json=NUEVO).status_code == 401
    cliente.post("/api/auth/registro", json=ANA)
    cliente.post("/api/auth/login", json=ANA)
    assert cliente.post("/api/productos", json=NUEVO).status_code == 403
    assert cliente.put("/api/productos/1", json=NUEVO).status_code == 403
    assert cliente.delete("/api/productos/1").status_code == 403


def test_cambios_del_admin_llegan_al_menu(admin):
    nombres = lambda pagina: [p["nombre"] for p in admin.get(f"/api/menu/{pagina}").json()]

    nuevo = admin.post("/api/productos", json=NUEVO).json()
    assert nombres("bebidas-calientes")[-1] == "Mocca"

    url = f"/api/productos/{nuevo['id']}"
    assert admin.put(url, json=NUEVO | {"categoria": "PAQUETES"}).status_code == 200
    assert "Mocca" not in nombres("bebidas-calientes")
    assert nombres("paquetes")[-1] == "Mocca"

    assert admin.delete(url).status_code == 204
    assert "Mocca" not in nombres("paquetes")
    assert admin.delete(url).status_code == 404


def test_editar_conserva_presentacion_y_posicion(admin):
    antes = admin.get("/api/menu/bebidas-frias-1").json()
    campos = {c: antes[0][c] for c in NUEVO}
    admin.put(f"/api/productos/{antes[0]['id']}", json=campos | {"precio": 1})
    assert admin.get("/api/menu/bebidas-frias-1").json() == [antes[0] | {"precio": 1}, *antes[1:]]


def test_imagen_con_esquema_peligroso(admin):
    r = admin.post("/api/productos", json=NUEVO | {"imagen": "javascript:alert(1)"})
    assert r.status_code == 422


def test_pedido_usa_precios_del_servidor(ana, db):
    a, b = ana.get("/api/menu/bebidas-frias-1").json()[:2]
    lineas = [
        {"producto_id": a["id"], "cantidad": 2, "precio": 1},
        {"producto_id": b["id"], "cantidad": 1},
    ]
    r = ana.post("/api/pedidos", json={"lineas": lineas})
    assert r.status_code == 201
    assert r.json()["total"] == a["precio"] * 2 + b["precio"]
    assert db.query(Pedido).one().usuario_id == db.query(Usuario).one().id


@pytest.mark.parametrize(
    "lineas,codigo",
    [
        ([], 422),
        ([{"producto_id": 1, "cantidad": 0}], 422),
        ([{"producto_id": 99999, "cantidad": 1}], 404),
    ],
)
def test_pedido_invalido(ana, lineas, codigo):
    assert ana.post("/api/pedidos", json={"lineas": lineas}).status_code == codigo


def test_borrar_producto_conserva_el_pedido(admin, db):
    admin.post("/api/pedidos", json={"lineas": [{"producto_id": 1, "cantidad": 1}]})
    assert admin.delete("/api/productos/1").status_code == 204
    db.expire_all()
    linea = db.query(LineaPedido).one()
    assert linea.producto_id is None and linea.nombre


def test_resenas(ana, db):
    resena = {"producto": "Brownie", "texto": "Muy rico"}
    assert ana.post("/api/resenas", json=resena).status_code == 201
    assert db.query(AutorResena).one().usuario_id == db.query(Usuario).one().id
    # Una por producto y cuenta, y solo de productos que existen.
    assert ana.post("/api/resenas", json=resena).status_code == 409
    assert ana.post("/api/resenas", json=resena | {"producto": "Spam"}).status_code == 404
    assert ana.post("/api/resenas", json=resena | {"texto": "  "}).status_code == 422
    ana.cookies.clear()
    assert [r["texto"] for r in ana.get("/api/resenas").json()] == ["Muy rico"]


@pytest.mark.parametrize(
    "contrasena", ["Corta1!", "sinmayuscula1!", "SinNumero!", "SinEspecial1", "Con espacio1", ""]
)
def test_contrasena_debil(cliente, contrasena):
    assert cliente.post("/api/auth/registro", json=ANA | {"contrasena": contrasena}).status_code == 422


def test_cookie_segura(cliente):
    cliente.post("/api/auth/registro", json=ANA)
    r = cliente.post("/api/auth/login", json=ANA)
    assert "secure" in r.headers["set-cookie"].lower()


def _login(cliente, contrasena, correo=ANA["correo"]):
    credenciales = {"correo": correo, "contrasena": contrasena}
    return cliente.post("/api/auth/login", json=credenciales).status_code


def test_limite_de_contrasenas_incorrectas(cliente):
    cliente.post("/api/auth/registro", json=ANA)
    assert [_login(cliente, "mala") for _ in range(6)] == [401] * 5 + [429]
    # Bloqueada también con la contraseña correcta, pero no las demás cuentas.
    assert _login(cliente, ANA["contrasena"]) == 429
    assert _login(cliente, "mala", "otra@cafe.co") == 401


def _motor_de_archivo(tmp_path):
    motor = crear_motor(POSTGRES or f"sqlite:///{(tmp_path / 'prueba.db').as_posix()}")
    Base.metadata.drop_all(motor)
    return motor


def test_limite_con_peticiones_simultaneas(tmp_path):
    motor = _motor_de_archivo(tmp_path)
    Base.metadata.create_all(motor)
    limite = Limite("prueba", 5, 60)

    def usar(_):
        with sessionmaker(motor)() as db:
            try:
                limite.consumir(db, "x")
                return 200
            except HTTPException as error:
                return error.status_code

    with ThreadPoolExecutor(8) as hilos:
        codigos = sorted(hilos.map(usar, range(20)))
    motor.dispose()
    assert codigos == [200] * 5 + [429] * 15


def test_limite_se_reinicia_al_vencer(db):
    limite = Limite("prueba", 1, 60)
    limite.consumir(db, "x")
    with pytest.raises(HTTPException):
        limite.consumir(db, "x")
    db.query(Intento).update({"vence": ahora()})
    db.commit()
    limite.consumir(db, "x")


def test_ip_del_cliente_en_vercel(cliente, monkeypatch):
    monkeypatch.setattr(limites, "EN_VERCEL", True)

    def entrar(ip):
        datos = {"correo": "x@cafe.co", "contrasena": "mala"}
        return cliente.post("/api/auth/login", json=datos, headers={"x-forwarded-for": ip})

    assert [entrar("1.1.1.1").status_code for _ in range(6)] == [401] * 5 + [429]
    assert entrar("2.2.2.2").status_code == 401


def test_varias_copias_arrancan_a_la_vez(tmp_path):
    if not POSTGRES:
        pytest.skip("Con SQLite solo hay un proceso")
    motor = _motor_de_archivo(tmp_path)
    with ThreadPoolExecutor(4) as hilos:
        list(hilos.map(lambda _: preparar(motor), range(4)))
    with sessionmaker(motor)() as db:
        assert db.scalar(select(func.count(Producto.id))) == len(json.loads(ARCHIVO.read_text("utf-8")))
    motor.dispose()


def test_entrar_bien_no_gasta_intentos(cliente):
    cliente.post("/api/auth/registro", json=ANA)
    assert [_login(cliente, ANA["contrasena"]) for _ in range(8)] == [200] * 8


def test_limites_por_ip(ana):
    cliente = ana
    nombres = list(dict.fromkeys(p["nombre"] for p in cliente.get("/api/productos").json()))[:6]
    resenas = [{"producto": nombre, "texto": "Rico"} for nombre in nombres]
    codigos = [cliente.post("/api/resenas", json=r).status_code for r in resenas]
    assert codigos == [201] * 5 + [429]

    pedido = {"lineas": [{"producto_id": 1, "cantidad": 1}]}
    r = [cliente.post("/api/pedidos", json=pedido) for _ in range(11)]
    assert [x.status_code for x in r] == [201] * 10 + [429]
    assert int(r[-1].headers["retry-after"]) > 0

    registros = [ANA | {"correo": f"ana{i}@cafe.co"} for i in range(11)]
    codigos = [cliente.post("/api/auth/registro", json=d).status_code for d in registros]
    # Uno de los 10 registros ya lo gastó la cuenta de Ana.
    assert codigos == [201] * 9 + [429] * 2


def test_solo_admin_elimina_resenas(ana):
    ana.post("/api/resenas", json={"producto": "Brownie", "texto": "Spam"})
    assert ana.delete("/api/resenas/1").status_code == 403
    ana.cookies.clear()
    assert ana.delete("/api/resenas/1").status_code == 401


def test_admin_elimina_resena(admin):
    resena = admin.post("/api/resenas", json={"producto": "Brownie", "texto": "Spam"}).json()
    assert admin.delete(f"/api/resenas/{resena['id']}").status_code == 204
    assert admin.get("/api/resenas").json() == []
    assert admin.delete(f"/api/resenas/{resena['id']}").status_code == 404


def _existencias(db, *cambios):
    for producto_id, cantidad in cambios:
        db.get(Producto, producto_id).cantidad = cantidad
    db.commit()


def _pedir(cliente, *lineas):
    cuerpo = {"lineas": [{"producto_id": p, "cantidad": c} for p, c in lineas]}
    return cliente.post("/api/pedidos", json=cuerpo)


def _pagar(cliente, pedido_id, aprobado=True):
    cuerpo = {"metodo": "tarjeta", "aprobado": aprobado}
    return cliente.post(f"/api/pedidos/{pedido_id}/pago", json=cuerpo)


def _quedan(cliente, producto_id):
    productos = cliente.get("/api/productos").json()
    return next(p["cantidad"] for p in productos if p["id"] == producto_id)


def test_solo_el_pago_aprobado_descuenta_las_existencias(ana, db):
    _existencias(db, (1, 5))
    # Repetir el producto en varias líneas no permite superar el total.
    assert _pedir(ana, (1, 3), (1, 3)).status_code == 409
    pedido = _pedir(ana, (1, 1), (1, 2)).json()
    assert pedido["estado"] == "pendiente" and pedido["segundos_restantes"] > 800
    assert _quedan(ana, 1) == 5

    pagado = _pagar(ana, pedido["id"])
    assert pagado.status_code == 200 and pagado.json()["estado"] == "pagado"
    assert pagado.json()["pago"]["referencia"].startswith("SIM-")
    assert _quedan(ana, 1) == 2
    # Ni se paga dos veces ni se cancela después de pagado.
    assert _pagar(ana, pedido["id"]).status_code == 409
    assert ana.post(f"/api/pedidos/{pedido['id']}/cancelar").status_code == 409
    assert _quedan(ana, 1) == 2
    assert _pedir(ana, (1, 3)).json()["detail"].endswith(": 2")


def test_pedido_sin_pagar_queda_cancelado(ana, db):
    rechazado, cancelado, vencido = (_pedir(ana, (1, 2)).json()["id"] for _ in range(3))
    assert _pagar(ana, rechazado, aprobado=False).json()["estado"] == "cancelado"
    assert ana.post(f"/api/pedidos/{cancelado}/cancelar").json()["estado"] == "cancelado"
    db.get(Pedido, vencido).creado -= timedelta(minutes=config.MINUTOS_PAGO)
    db.commit()
    for pedido_id in (rechazado, cancelado, vencido):
        assert ana.get(f"/api/pedidos/{pedido_id}").json()["estado"] == "cancelado"
        assert _pagar(ana, pedido_id).status_code == 409
    assert _quedan(ana, 1) == 100


def test_si_se_agota_mientras_paga_no_se_vende(ana, db):
    pedido = _pedir(ana, (1, 1), (2, 1)).json()["id"]
    _existencias(db, (1, 5), (2, 0))
    r = _pagar(ana, pedido)
    assert r.status_code == 409 and r.json()["detail"].endswith("está agotado")
    assert ana.get(f"/api/pedidos/{pedido}").json()["estado"] == "cancelado"
    assert (_quedan(ana, 1), _quedan(ana, 2)) == (5, 0)


def test_no_se_paga_un_producto_eliminado(admin):
    pedido = _pedir(admin, (1, 1)).json()["id"]
    admin.delete("/api/productos/1")
    assert _pagar(admin, pedido).status_code == 404
    assert admin.get(f"/api/pedidos/{pedido}").json()["estado"] == "cancelado"


def test_nadie_ve_ni_paga_pedidos_ajenos(ana):
    pedido = _pedir(ana, (1, 1)).json()["id"]
    ana.post("/api/auth/registro", json=ANA | {"correo": "eva@cafe.co"})
    ana.post("/api/auth/login", json=ANA | {"correo": "eva@cafe.co"})
    assert ana.get("/api/pedidos").json() == []
    codigos = lambda: {
        ana.get(f"/api/pedidos/{pedido}").status_code,
        _pagar(ana, pedido).status_code,
        ana.post(f"/api/pedidos/{pedido}/cancelar").status_code,
    }
    assert codigos() == {404}
    ana.cookies.clear()
    assert codigos() == {401}


@pytest.mark.parametrize("mismo_pedido", [False, True])
def test_pagos_simultaneos_no_venden_de_mas(tmp_path, mismo_pedido):
    motor = _motor_de_archivo(tmp_path)
    Base.metadata.create_all(motor)
    abrir = sessionmaker(motor)
    with abrir() as db:
        ana = Usuario(id=1, nombre="Ana", correo="ana@cafe.co", contrasena="x")
        ana.contacto = Contacto(telefono="3001112233")
        db.add(ana)
        db.add(
            Producto(id=1, nombre="Café", descripcion="x", precio=1, cantidad=5, categoria="x", imagen="/")
        )
        db.commit()
        datos = PedidoEntrada(lineas=[{"producto_id": 1, "cantidad": 1}])
        pedidos = [registrar_pedido(datos, db, ana).id for _ in range(1 if mismo_pedido else 16)]

    def pagar(i):
        with abrir() as db:
            try:
                pago = PagoEntrada(metodo="pse", aprobado=True)
                pagar_pedido(pedidos[i % len(pedidos)], pago, db, db.get(Usuario, 1))
                return 200
            except HTTPException as error:
                return error.status_code

    with ThreadPoolExecutor(8) as hilos:
        codigos = sorted(hilos.map(pagar, range(16)))
    vendidos = 1 if mismo_pedido else 5
    with abrir() as db:
        assert db.get(Producto, 1).cantidad == 5 - vendidos
        assert db.query(Pago).filter(Pago.aprobado).count() == vendidos
    motor.dispose()
    assert codigos == [200] * vendidos + [409] * (16 - vendidos)


def test_editar_sin_cantidad_conserva_las_existencias(admin, db):
    _existencias(db, (1, 7))
    datos = {c: v for c, v in NUEVO.items() if c != "cantidad"}
    assert admin.put("/api/productos/1", json=datos).json()["cantidad"] == 7
    assert admin.put("/api/productos/1", json=NUEVO | {"cantidad": 0}).json()["cantidad"] == 0
    assert admin.post("/api/productos", json=datos).status_code == 422


def test_sin_sesion_solo_se_puede_mirar(cliente, db):
    pedido = {"lineas": [{"producto_id": 1, "cantidad": 1}]}
    assert cliente.post("/api/pedidos", json=pedido).status_code == 401
    resena = {"producto": "Brownie", "texto": "Rico"}
    assert cliente.post("/api/resenas", json=resena).status_code == 401
    assert db.get(Producto, 1).cantidad == 100
    assert cliente.get("/api/menu/populares").status_code == 200


def test_login_de_administradores(admin):
    entrar = lambda correo, clave: admin.post(
        "/api/auth/login", json={"correo": correo, "contrasena": clave, "solo_admin": True}
    )
    assert entrar("admin@cafe.co", "clave").status_code == 200
    admin.cookies.clear()
    admin.post("/api/auth/registro", json=ANA)
    assert entrar(ANA["correo"], "mala").status_code == 401
    r = entrar(ANA["correo"], ANA["contrasena"])
    assert r.status_code == 403 and "set-cookie" not in r.headers


def test_id_demasiado_grande(ana):
    pedido = {"lineas": [{"producto_id": 2**63, "cantidad": 1}]}
    assert ana.post("/api/pedidos", json=pedido).status_code == 422


def test_cuerpo_demasiado_grande(cliente):
    r = cliente.post("/api/resenas", json={"producto": "a", "texto": "a" * MAXIMO_CUERPO})
    assert r.status_code == 413


def test_crear_admin_no_conserva_el_acceso_de_quien_registro_el_correo(
    cliente, db, ejecutar_crear_admin
):
    cliente.post("/api/auth/registro", json=ANA)
    assert _login(cliente, ANA["contrasena"]) == 200

    ejecutar_crear_admin(ANA["correo"])
    assert cliente.get("/api/auth/yo").json() is None
    assert _login(cliente, ANA["contrasena"]) == 401
    assert _login(cliente, "NuevaClave1!") == 200
    yo = cliente.get("/api/auth/yo").json()
    assert yo["es_admin"] and yo["nombre"] == "Administrador"


def test_crear_admin_rechaza_contrasena_debil(db, ejecutar_crear_admin):
    with pytest.raises(SystemExit):
        ejecutar_crear_admin("nuevo@cafe.co", clave="debil")
    assert db.query(Usuario).count() == 0


def test_cambio_de_contrasena_durante_el_login(cliente, db, monkeypatch):
    cliente.post("/api/auth/registro", json=ANA)
    original = seguridad.verificar_contrasena

    def verificar_y_cambiar(contrasena, guardada):
        correcta = original(contrasena, guardada)
        db.query(Usuario).update({"contrasena": seguridad.cifrar_contrasena("Distinta1!")})
        db.commit()
        return correcta

    monkeypatch.setattr("app.rutas.autenticacion.verificar_contrasena", verificar_y_cambiar)
    assert _login(cliente, ANA["contrasena"]) == 401
    assert db.scalar(select(func.count()).select_from(Sesion)) == 0


@pytest.fixture
def buzon(monkeypatch):
    correos = []
    monkeypatch.setattr(config, "SMTP_SERVIDOR", "smtp.ejemplo.com")
    monkeypatch.setattr("app.correo.enviar", lambda *datos: correos.append(datos))
    return correos


def _pedir_enlace(cliente, buzon, correo=ANA["correo"]):
    assert cliente.post("/api/auth/recuperar", json={"correo": correo}).status_code == 204
    return re.search(r"/restablecer#(\S+)", buzon[-1][2])[1]


def _restablecer(cliente, token, contrasena="Distinta1!"):
    datos = {"token": token, "contrasena": contrasena}
    return cliente.post("/api/auth/restablecer", json=datos).status_code


def test_recuperar_contrasena(ana, buzon, db):
    otro = _pedir_enlace(ana, buzon)
    token = _pedir_enlace(ana, buzon)
    assert buzon[-1][0] == ANA["correo"]
    assert token not in [r.token_hash for r in db.query(Recuperacion)]

    # Una contraseña débil no gasta el enlace.
    assert _restablecer(ana, token, "debil") == 422
    assert _restablecer(ana, token) == 204
    # Se cierran las sesiones y dejan de valer todos los enlaces.
    assert ana.get("/api/auth/yo").json() is None
    assert _restablecer(ana, token) == 400
    assert _restablecer(ana, otro) == 400
    assert _login(ana, ANA["contrasena"]) == 401
    assert _login(ana, "Distinta1!") == 200


def test_recuperar_no_revela_si_el_correo_existe(cliente, buzon, db):
    r = cliente.post("/api/auth/recuperar", json={"correo": "nadie@cafe.co"})
    assert r.status_code == 204
    assert buzon == [] and db.query(Recuperacion).count() == 0


def test_enlace_vencido_o_inventado(ana, buzon, db):
    token = _pedir_enlace(ana, buzon)
    db.query(Recuperacion).update({"expira": ahora()})
    db.commit()
    assert _restablecer(ana, token) == 400
    assert _restablecer(ana, "inventado") == 400
    assert _login(ana, ANA["contrasena"]) == 200


def test_recuperar_desbloquea_la_cuenta(ana, buzon):
    assert [_login(ana, "mala") for _ in range(6)][-1] == 429
    assert _restablecer(ana, _pedir_enlace(ana, buzon)) == 204
    assert _login(ana, "Distinta1!") == 200


def _desde(monkeypatch, ip):
    monkeypatch.setattr(limites, "EN_VERCEL", True)
    return {"x-forwarded-for": ip}


def test_limite_de_correos_por_cuenta(cliente, buzon, monkeypatch):
    def pedir(ip, correo="x@cafe.co"):
        cabeceras = _desde(monkeypatch, ip)
        r = cliente.post("/api/auth/recuperar", json={"correo": correo}, headers=cabeceras)
        return r.status_code

    # Una sola IP no agota los correos de otra persona.
    assert [pedir("1.1.1.1") for _ in range(4)] == [204] * 3 + [429]
    # Las variantes que llegan al mismo buzón comparten el límite.
    codigos = [pedir("2.2.2.2", f"x+{i}@cafe.co") for i in range(3)]
    assert codigos == [204] * 2 + [429]
    assert [pedir("3.3.3.3", c) for c in ("a.b@gmail.com", "ab@gmail.com", "ab+1@gmail.com", "ab@gmail.com")] == [
        204, 204, 204, 429,
    ]


@pytest.mark.parametrize(
    "correo", ["a<ana@cafe.co>", "a@b.co,ana@cafe.co", "a@b.co;c", '"a"@b.co', "a\x00@b.co", "a:b@c.co"]
)
def test_correo_que_no_es_una_direccion(cliente, correo):
    assert cliente.post("/api/auth/registro", json=ANA | {"correo": correo}).status_code == 422


def test_recuperar_no_conserva_datos_de_quien_registro_el_correo(ana, buzon, db):
    token = _pedir_enlace(ana, buzon)
    assert ANA["nombre"] not in buzon[-1][2]
    assert _restablecer(ana, token) == 204
    db.expire_all()
    assert db.query(Contacto).count() == 0


def test_fallar_desde_muchas_ip_no_bloquea_al_dueno_de_la_cuenta(cliente, monkeypatch):
    cliente.post("/api/auth/registro", json=ANA)

    def entrar(ip, contrasena):
        cabeceras = _desde(monkeypatch, ip)
        datos = ANA | {"contrasena": contrasena}
        return cliente.post("/api/auth/login", json=datos, headers=cabeceras).status_code

    monkeypatch.setattr(limites.FALLOS_POR_CUENTA, "maximo", 3)
    assert entrar("9.9.9.9", ANA["contrasena"]) == 200
    assert [entrar(f"1.1.1.{i}", "mala") for i in range(4)] == [401] * 3 + [429]
    assert entrar("2.2.2.2", ANA["contrasena"]) == 429
    assert entrar("9.9.9.9", ANA["contrasena"]) == 200
    # La IP conocida conserva su propio límite.
    assert [entrar("9.9.9.9", "mala") for _ in range(6)] == [401] * 5 + [429]


def test_otro_sitio_no_puede_cerrar_la_sesion(cliente):
    # La cookie es SameSite: desde otro sitio la petición llega sin ella.
    assert "set-cookie" not in cliente.post("/api/auth/logout").headers


def test_crear_admin_si_el_correo_cambia_mientras_se_escribe_la_clave(
    ana, db, ejecutar_crear_admin
):
    def cambiar(_):
        db.query(Usuario).update({"correo": "atacante@cafe.co"})
        db.commit()
        return "NuevaClave1!"

    ejecutar_crear_admin(ANA["correo"], clave=cambiar)
    assert not db.query(Usuario).filter_by(correo="atacante@cafe.co").one().es_admin
    assert db.query(Usuario).filter_by(correo=ANA["correo"]).one().es_admin


def test_recuperar_sin_servidor_de_correo(cliente, monkeypatch):
    monkeypatch.setattr(config, "SMTP_SERVIDOR", "")
    r = cliente.post("/api/auth/recuperar", json={"correo": ANA["correo"]})
    assert r.status_code == 503
