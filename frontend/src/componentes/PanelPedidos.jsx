import { useState } from 'react';
import { api } from '../api.js';
import { ESTADOS_PEDIDO, formatearFecha, formatearPrecio } from '../formato.js';
import { usarConsulta } from '../usarConsulta.js';

// Lo que el vendedor puede hacer con un pedido, según su estado.
const ACCIONES = {
  pagado: { siguiente: 'listo', texto: 'Listo', clase: 'btn-success' },
  listo: { siguiente: 'entregado', texto: 'Entregado', clase: 'btn-primary', anterior: 'pagado' },
  entregado: { anterior: 'listo' },
};

function Pedido({ pedido, alCambiar }) {
  const [enviando, setEnviando] = useState(false);
  const { id, creado, cliente, lineas, estado, total } = pedido;
  const { siguiente, texto, clase, anterior } = ACCIONES[estado] ?? {};

  const cambiar = async (nuevo) => {
    setEnviando(true);
    try {
      await api.cambiarEstadoPedido(id, estado, nuevo);
    } catch (error) {
      alert(error.message);
    }
    // También si falla: otro vendedor pudo haberlo cambiado antes.
    await alCambiar();
    setEnviando(false);
  };

  return (
    <tr>
      <td className="corto">#{id}</td>
      <td className="corto">{formatearFecha(creado)}</td>
      <td>{cliente?.nombre ?? 'Sin cuenta'}</td>
      <td className="corto">
        {cliente?.telefono ? (
          <a href={`tel:${cliente.telefono}`}>{cliente.telefono}</a>
        ) : (
          <span className="nota">Sin teléfono</span>
        )}
      </td>
      <td>
        <ul>
          {lineas.map(({ nombre, cantidad }, i) => (
            <li key={i}>
              {cantidad} × {nombre}
            </li>
          ))}
        </ul>
      </td>
      <td className="corto">
        <span className={`punto bg-${ESTADOS_PEDIDO[estado].color}`} />
        {ESTADOS_PEDIDO[estado].texto}
      </td>
      <td className="numero">{formatearPrecio(total)}</td>
      <td>
        <div className="acciones">
          {anterior && (
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              aria-label={`Deshacer: pedido ${id}`}
              disabled={enviando}
              onClick={() => cambiar(anterior)}
            >
              Deshacer
            </button>
          )}
          {siguiente && (
            <button
              type="button"
              className={`btn btn-sm ${clase}`}
              aria-label={`${texto}: pedido ${id}`}
              disabled={enviando}
              onClick={() => cambiar(siguiente)}
            >
              {texto}
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

function Tabla({ pedidos, alCambiar }) {
  return (
    <div className="table-responsive">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Pedido</th>
            <th scope="col">Fecha</th>
            <th scope="col">Cliente</th>
            <th scope="col">Teléfono</th>
            <th scope="col">Productos</th>
            <th scope="col">Estado</th>
            <th scope="col" className="numero">
              Total
            </th>
            <th scope="col" className="numero">
              Marcar como
            </th>
          </tr>
        </thead>
        <tbody>
          {pedidos.map((pedido) => (
            <Pedido key={pedido.id} pedido={pedido} alCambiar={alCambiar} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Pedidos de todos los clientes. Necesita Bootstrap y panelPedidos.css. */
export default function PanelPedidos() {
  const { datos: pedidos, error, actualizar } = usarConsulta(api.pedidosDeTodos, 15000);
  const con = (...estados) => pedidos.filter(({ estado }) => estados.includes(estado));
  // Del más antiguo al más reciente: es el orden en que hay que atenderlos.
  const porEntregar = pedidos && con('pagado', 'listo').reverse();
  const otros = pedidos && con('entregado', 'pendiente', 'cancelado');

  return (
    <div className="panel-pedidos">
      {error && <div className="alert alert-danger">{error}</div>}
      {!pedidos && !error && <p className="nota">Cargando pedidos...</p>}
      {pedidos && (
        <>
          <h2>Por entregar ({porEntregar.length})</h2>
          {porEntregar.length > 0 ? (
            <Tabla pedidos={porEntregar} alCambiar={actualizar} />
          ) : (
            <p className="nota">No hay pedidos por entregar.</p>
          )}
        </>
      )}
      {otros?.length > 0 && (
        <>
          <h2>Entregados y sin pagar</h2>
          <p className="nota">Solo los más recientes. Los que no están pagados no se alistan.</p>
          <Tabla pedidos={otros} alCambiar={actualizar} />
        </>
      )}
    </div>
  );
}
