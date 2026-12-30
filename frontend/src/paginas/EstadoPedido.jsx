import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import swiperCss from 'swiper/swiper-bundle.css?inline';
import { api } from '../api.js';
import styleCss from '../estilos/style.css?inline';
import tiempoCss from '../estilos/stylesTiempo.css?inline';
import { usarConsulta } from '../usarConsulta.js';
import { usarEstilos } from '../usarEstilos.js';

const ESTILOS = [tiempoCss, styleCss, swiperCss];
// Si el vendedor no marca un pedido, se deja de mostrar cuando pasa este tiempo del
// estimado, en segundos.
const MAXIMO_ATRASO = 2 * 60 * 60;

const dosDigitos = (n) => String(n).padStart(2, '0');

// El servidor dice cuánto falta desde que se pagó: por eso no se reinicia al volver.
// Se guarda la hora estimada, porque los navegadores frenan los relojes de
// las pestañas ocultas.
async function pedidosPorRecoger() {
  const pedidos = await api.misPedidos();
  const recibido = Date.now();
  return pedidos
    .filter(
      ({ estado, segundos_para_recoger: s }) =>
        estado === 'listo' || (estado === 'pagado' && s > -MAXIMO_ATRASO),
    )
    .map(({ id, estado, segundos_para_recoger: s }) => ({
      id,
      listo: estado === 'listo',
      estimada: recibido + s * 1000,
    }));
}

function Listo({ id }) {
  return (
    <section>
      <p className="horaRecogida">
        Su pedido n.º {id} está <strong>listo para recoger</strong>
      </p>
      <div className="temporizador">
        <p id="tiempoDisponible">¡Listo!</p>
      </div>
    </section>
  );
}

function Espera({ id, estimada }) {
  const [ahora, setAhora] = useState(Date.now);
  const restante = Math.max(0, Math.ceil((estimada - ahora) / 1000));
  const terminado = restante === 0;

  useEffect(() => {
    if (terminado) return;
    const reloj = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(reloj);
  }, [terminado]);

  return (
    <section>
      <p className="horaRecogida">
        {terminado
          ? `Su pedido n.º ${id} está tardando un poco más:`
          : `Su pedido n.º ${id} estará listo para recoger en:`}
      </p>
      <div className="temporizador">
        <p id="tiempoDisponible">
          {terminado
            ? 'Ya casi'
            : `${dosDigitos(Math.floor(restante / 60))}:${dosDigitos(restante % 60)}`}
        </p>
      </div>
    </section>
  );
}

export default function EstadoPedido() {
  usarEstilos(ESTILOS);
  const { datos: pedidos, error } = usarConsulta(pedidosPorRecoger, 10000);
  const enPreparacion = pedidos?.some(({ listo }) => !listo);

  return (
    <>
      <title>Estado de su Pedido</title>
      <div className="container">
        <div className="pedido">
          <h1>ESTADO DE SU PEDIDO</h1>
          {error && <p role="alert">{error}</p>}
          {!pedidos && !error && <p>Cargando...</p>}
          {pedidos?.map(({ id, listo, estimada }) =>
            listo ? <Listo key={id} id={id} /> : <Espera key={id} id={id} estimada={estimada} />,
          )}
          {pedidos?.length === 0 && (
            <p className="horaRecogida">No tiene pedidos por recoger.</p>
          )}
          {enPreparacion && (
            <>
              <div className="espera">
                <span className="personaje">⏳</span>
              </div>
              <p className="aviso">
                El tiempo es estimado. Por favor, recoja su pedido cuando aquí diga «¡Listo!».
              </p>
            </>
          )}
          <p className="aviso">
            <Link to="/pedidos">Ver mis pedidos</Link>
          </p>
        </div>
      </div>
    </>
  );
}
