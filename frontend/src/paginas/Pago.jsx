import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import fontAwesomeCss from '@fortawesome/fontawesome-free/css/all.min.css?inline';
import { api } from '../api.js';
import GranosCafe from '../componentes/GranosCafe.jsx';
import { usarCarrito } from '../contexto/carrito.jsx';
import { usarExigirSesion } from '../contexto/sesion.jsx';
import pagoCss from '../estilos/pago.css?inline';
import styleCss from '../estilos/style.css?inline';
import { formatearPrecio } from '../formato.js';
import { usarEstilos } from '../usarEstilos.js';

const ESTILOS = [styleCss, fontAwesomeCss, pagoCss];
const METODOS = {
  tarjeta: { nombre: 'Tarjeta', icono: 'fa-solid fa-credit-card' },
  pse: { nombre: 'PSE', icono: 'fa-solid fa-building-columns' },
  daviplata: { nombre: 'Daviplata', icono: 'fa-solid fa-mobile-screen' },
};
// Únicas tarjetas que se aceptan: así nadie llega a usar una de verdad.
const TARJETAS = [
  { numero: '4242 4242 4242 4242', aprobado: true, texto: 'Tarjeta que aprueba' },
  { numero: '4000 0000 0000 0002', aprobado: false, texto: 'Tarjeta que rechaza' },
];
const TARJETA_VACIA = { numero: '', nombre: '', vence: '', cvc: '' };
const DEMORA = 1500; // ms que "tarda el banco"

const soloDigitos = (texto, maximo) => texto.replace(/\D/g, '').slice(0, maximo);
const FORMATOS = {
  numero: (v) => soloDigitos(v, 16).replace(/(\d{4})(?=\d)/g, '$1 '),
  nombre: (v) => v.slice(0, 50),
  vence: (v) => soloDigitos(v, 4).replace(/^(\d\d)(?=\d)/, '$1/'),
  cvc: (v) => soloDigitos(v, 3),
};

function errorDeTarjeta({ numero, nombre, vence, cvc }) {
  if (!TARJETAS.some((t) => t.numero === numero)) {
    return 'Esta pasarela es una simulación: usa una de las tarjetas de prueba.';
  }
  if (!nombre.trim()) return 'Escribe el nombre del titular.';
  const [mes, ano] = vence.split('/').map(Number);
  // El primer día del mes siguiente al del vencimiento.
  if (vence.length !== 5 || mes < 1 || mes > 12 || new Date(2000 + ano, mes, 1) <= new Date()) {
    return 'Revisa la fecha de vencimiento (MM/AA).';
  }
  return cvc.length === 3 ? null : 'El código de seguridad tiene 3 números.';
}

function FormularioTarjeta({ total, alPagar }) {
  const [tarjeta, setTarjeta] = useState(TARJETA_VACIA);
  const [error, setError] = useState(null);

  const campo = (clave, etiqueta, extra) => (
    <label className={`campo campo-${clave}`}>
      {etiqueta}
      <input
        value={tarjeta[clave]}
        onChange={(e) => setTarjeta({ ...tarjeta, [clave]: FORMATOS[clave](e.target.value) })}
        autoComplete="off"
        {...extra}
      />
    </label>
  );
  const enviar = (e) => {
    e.preventDefault();
    const problema = errorDeTarjeta(tarjeta);
    setError(problema);
    if (!problema) alPagar(TARJETAS.find((t) => t.numero === tarjeta.numero).aprobado);
  };

  return (
    <form onSubmit={enviar} noValidate>
      <div className="tarjetas-prueba">
        {TARJETAS.map(({ numero, texto }) => (
          <button
            type="button"
            className="secundario"
            key={numero}
            onClick={() => {
              const ano = (new Date().getFullYear() + 2) % 100;
              setTarjeta({ numero, nombre: 'Cliente de prueba', vence: `12/${ano}`, cvc: '123' });
              setError(null);
            }}
          >
            {texto}
          </button>
        ))}
      </div>
      <div className="campos">
        {campo('numero', 'Número de la tarjeta', { inputMode: 'numeric', placeholder: '4242 4242 4242 4242' })}
        {campo('nombre', 'Nombre del titular')}
        {campo('vence', 'Vence', { inputMode: 'numeric', placeholder: 'MM/AA' })}
        {campo('cvc', 'Código (CVC)', { inputMode: 'numeric', placeholder: '123' })}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="principal">Pagar {formatearPrecio(total)}</button>
    </form>
  );
}

/** Pantalla del "banco", donde se autoriza un pago con PSE o Daviplata. */
function Autorizacion({ metodo, total, alPagar }) {
  return (
    <div className="autorizacion">
      <p>
        {metodo === 'pse' ? 'Banco de prueba' : 'Daviplata de prueba'} te pide autorizar este pago:
      </p>
      <p className="monto">{formatearPrecio(total)}</p>
      <button className="principal" onClick={() => alPagar(true)}>
        Autorizar pago
      </button>
      <button className="secundario" onClick={() => alPagar(false)}>
        Rechazar pago
      </button>
    </div>
  );
}

function Resumen({ pedido }) {
  return (
    <section className="resumen">
      <h2>Pedido n.º {pedido.id}</h2>
      <ul>
        {pedido.lineas.map(({ nombre, precio, cantidad }, i) => (
          <li key={i}>
            <span>
              {cantidad} × {nombre}
            </span>
            <span>{formatearPrecio(precio * cantidad)}</span>
          </li>
        ))}
      </ul>
      <p className="total">
        <span>Total</span>
        <span>{formatearPrecio(pedido.total)}</span>
      </p>
    </section>
  );
}

function Resultado({ pedido, aviso }) {
  const { articulos, confirmarPedido } = usarCarrito();
  const { mostrarError } = usarExigirSesion();
  const navegar = useNavigate();
  const [enviando, setEnviando] = useState(false);

  if (pedido.pago?.aprobado) {
    return (
      <section className="resultado" role="status">
        <i className="fa-solid fa-circle-check aprobado" aria-hidden="true" />
        <h2>Pago aprobado</h2>
        <p>
          {METODOS[pedido.pago.metodo].nombre}, referencia {pedido.pago.referencia}
        </p>
        <Link className="principal" to="/estado-pedido">
          Ver el estado del pedido
        </Link>
        <Link className="secundario" to="/menu">
          Volver al menú
        </Link>
      </section>
    );
  }

  const reintentar = async () => {
    setEnviando(true);
    try {
      const nuevo = await confirmarPedido();
      navegar(`/pago/${nuevo.id}`, { replace: true });
    } catch (error) {
      mostrarError(error);
      setEnviando(false);
    }
  };
  return (
    <section className="resultado" role="status">
      <i className="fa-solid fa-circle-xmark rechazado" aria-hidden="true" />
      <h2>{pedido.pago?.metodo ? 'Pago rechazado' : 'Pedido cancelado'}</h2>
      <p>{aviso ?? 'El pedido no se pagó y quedó cancelado.'} No se hizo ningún cobro.</p>
      {articulos.length > 0 && (
        <button className="principal" onClick={reintentar} disabled={enviando}>
          Intentar de nuevo
        </button>
      )}
      <Link className="secundario" to="/menu">
        Volver al menú
      </Link>
    </section>
  );
}

function Pasarela({ id }) {
  const { vaciar } = usarCarrito();
  const { mostrarError } = usarExigirSesion();
  const [pedido, setPedido] = useState(null);
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [metodo, setMetodo] = useState('tarjeta');
  const [procesando, setProcesando] = useState(false);
  const [restante, setRestante] = useState(0);
  const pendiente = pedido?.estado === 'pendiente';

  const consultar = useCallback(async () => {
    try {
      setPedido(await api.pedido(id));
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, [id]);
  useEffect(() => {
    consultar();
  }, [consultar]);

  // Con la hora de vencimiento, y no restando segundos: los navegadores frenan
  // los relojes de las pestañas ocultas.
  useEffect(() => {
    if (!pendiente || procesando) return;
    const vence = Date.now() + pedido.segundos_restantes * 1000;
    const contar = () => {
      const segundos = Math.max(0, Math.ceil((vence - Date.now()) / 1000));
      setRestante(segundos);
      if (segundos === 0) consultar();
    };
    contar();
    const reloj = setInterval(contar, 1000);
    return () => clearInterval(reloj);
  }, [pedido, pendiente, procesando, consultar]);

  const terminar = async (accion) => {
    setProcesando(true);
    try {
      const cerrado = await accion();
      if (cerrado.pago?.aprobado) vaciar();
      setPedido(cerrado);
    } catch (e) {
      if (e.estado === 401) mostrarError(e);
      else {
        setAviso(`${e.message}.`);
        await consultar();
      }
    } finally {
      setProcesando(false);
    }
  };
  const pagar = (aprobado) =>
    terminar(async () => {
      await new Promise((listo) => setTimeout(listo, DEMORA));
      return api.pagarPedido(id, { metodo, aprobado });
    });

  if (error) {
    return (
      <section className="resultado">
        <p className="error" role="alert">
          {error}
        </p>
        <button className="principal" onClick={consultar}>
          Reintentar
        </button>
        <Link className="secundario" to="/menu">
          Volver al menú
        </Link>
      </section>
    );
  }
  if (!pedido) return <p className="nota">Cargando pedido...</p>;

  return (
    <div className="columnas-pago">
      <Resumen pedido={pedido} />
      {!pendiente && <Resultado pedido={pedido} aviso={aviso} />}
      {pendiente && procesando && (
        <section className="resultado" role="status">
          <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
          <h2>Procesando...</h2>
          <p>No cierres esta página.</p>
        </section>
      )}
      {pendiente && !procesando && (
        <section>
          {aviso && (
            <p className="error" role="alert">
              {aviso}
            </p>
          )}
          <fieldset className="metodos">
            <legend>¿Cómo quieres pagar?</legend>
            {Object.entries(METODOS).map(([clave, { nombre, icono }]) => (
              <label key={clave}>
                <input
                  type="radio"
                  name="metodo"
                  checked={metodo === clave}
                  onChange={() => setMetodo(clave)}
                />
                <i className={icono} aria-hidden="true" />
                {nombre}
              </label>
            ))}
          </fieldset>
          {metodo === 'tarjeta' ? (
            <FormularioTarjeta total={pedido.total} alPagar={pagar} />
          ) : (
            <Autorizacion metodo={metodo} total={pedido.total} alPagar={pagar} />
          )}
          <p className="nota">
            Tienes {Math.floor(restante / 60)}:{String(restante % 60).padStart(2, '0')} para pagar.
            Después el pedido se cancela.
          </p>
          <button className="enlace" onClick={() => terminar(() => api.cancelarPedido(id))}>
            Cancelar pedido
          </button>
        </section>
      )}
    </div>
  );
}

export default function Pago() {
  usarEstilos(ESTILOS);
  const { id } = useParams();
  return (
    <>
      <title>Pago</title>
      <main className="pasarela">
        <h1>Pago</h1>
        <p className="aviso-simulacion">
          <strong>Pago simulado.</strong> No se cobra dinero. No escribas datos de tarjetas reales.
        </p>
        {id ? (
          <Pasarela key={id} id={id} />
        ) : (
          <section className="resultado">
            <h2>No tienes un pedido por pagar</h2>
            <p>Añade productos al carrito y elige «Proceder al pago».</p>
            <Link className="principal" to="/menu">
              Ir al menú
            </Link>
          </section>
        )}
      </main>
      <GranosCafe />
    </>
  );
}
