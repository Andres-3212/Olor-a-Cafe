import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import Encabezado from '../componentes/Encabezado.jsx';
import { usarCarrito } from '../contexto/carrito.jsx';
import movilCss from '../estilos/movil.css?inline';
import carritoCss from '../estilos/carrito.css?inline';
import misPedidosCss from '../estilos/misPedidos.css?inline';
import styleCss from '../estilos/style.css?inline';
import { ESTADOS_PEDIDO, formatearFecha, formatearPrecio } from '../formato.js';
import { usarConsulta } from '../usarConsulta.js';
import { INTERVALO } from '../usarProductos.js';
import { usarEstilos } from '../usarEstilos.js';

const ESTILOS = [styleCss, carritoCss, misPedidosCss, movilCss];

function Pedido({ pedido, productos }) {
  const { repetir, abierto, alternar } = usarCarrito();
  const [resultado, setResultado] = useState(null);
  const { id, creado, estado, total, lineas } = pedido;

  // Hasta que cargan los productos no se sabe cuáles están agotados.
  const problemaDe = ({ producto_id }) => {
    if (!productos) return null;
    const producto = productos.find((p) => p.id === producto_id);
    if (!producto) return 'Ya no está disponible';
    return producto.cantidad === 0 ? 'Agotado' : null;
  };
  const nadaDisponible = lineas.every(problemaDe);

  return (
    <li className="pedido-anterior">
      <div className="datos">
        <h2>Pedido n.º {id}</h2>
        <p className="nota">
          {formatearFecha(creado)}, <span className={estado}>{ESTADOS_PEDIDO[estado].texto}</span>
        </p>
        <ul>
          {lineas.map((linea, i) => {
            const problema = problemaDe(linea);
            return (
              <li key={i}>
                {linea.cantidad} × {linea.nombre}
                {problema && <strong className="agotado">{problema}</strong>}
              </li>
            );
          })}
        </ul>
        <p className="total">Total: {formatearPrecio(total)}</p>
      </div>
      <button
        type="button"
        disabled={!productos || nadaDisponible}
        onClick={() => setResultado(repetir(lineas, productos))}
      >
        Pedir nuevamente
      </button>
      {resultado && (
        <p className={resultado.faltantes.length > 0 ? 'mensaje error' : 'mensaje'} role="status">
          {resultado.faltantes.length > 0 && `${resultado.faltantes.join('. ')}. `}
          {resultado.agregado
            ? `Añadimos ${resultado.faltantes.length > 0 ? 'lo demás' : 'los productos'} al carrito.`
            : 'No añadimos nada al carrito.'}
        </p>
      )}
      {resultado?.agregado && !abierto && (
        <button type="button" className="ver-carrito" onClick={alternar}>
          Ver carrito
        </button>
      )}
    </li>
  );
}

/** Historial de pedidos del cliente. */
export default function MisPedidos() {
  usarEstilos(ESTILOS);
  const { datos: pedidos, error } = usarConsulta(api.misPedidos, 30000);
  const { datos: productos } = usarConsulta(api.productos, INTERVALO);

  return (
    <>
      <title>Mis pedidos</title>
      <Encabezado />
      <main className="mis-pedidos">
        <h1>Mis pedidos</h1>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {!pedidos && !error && <p>Cargando pedidos...</p>}
        {pedidos?.length === 0 && (
          <p>
            Todavía no has hecho pedidos. <Link to="/menu">Ver el menú</Link>
          </p>
        )}
        {pedidos?.length > 0 && (
          <ul className="historial">
            {pedidos.map((pedido) => (
              <Pedido key={pedido.id} pedido={pedido} productos={productos} />
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
