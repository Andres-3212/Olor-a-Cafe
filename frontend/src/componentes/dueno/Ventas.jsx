import { useState } from 'react';
import { api } from '../../api.js';
import { formatearPrecio } from '../../formato.js';
import { usarConsulta } from '../../usarConsulta.js';

const PERIODOS = {
  dia: { opcion: 'Hoy', titulo: 'Ganancia del día' },
  semana: { opcion: 'Esta semana', titulo: 'Ganancia de la semana' },
  mes: { opcion: 'Este mes', titulo: 'Ganancia del mes' },
};

const COMPACTO = new Intl.NumberFormat('es-CO', { notation: 'compact' });
const DIA_CORTO = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' });
const DIA_LARGO = new Intl.DateTimeFormat('es-CO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

// "2026-03-18" en hora local: new Date(texto) la tomaría como UTC y daría el día anterior.
const aFecha = (texto) => {
  const [ano, mes, dia] = texto.split('-').map(Number);
  return new Date(ano, mes - 1, dia);
};
const contarPedidos = (n) => (n === 1 ? '1 pedido' : `${n} pedidos`);

/** Marcas redondas para el eje, de 0 a un valor que cubra el máximo. */
function marcasDelEje(maximo) {
  if (maximo === 0) return [0];
  const base = 10 ** Math.floor(Math.log10(maximo / 4));
  const paso = [1, 2, 2.5, 5, 10].map((n) => n * base).find((n) => n * 4 >= maximo);
  return Array.from({ length: Math.ceil(maximo / paso) + 1 }, (_, i) => i * paso);
}

function GraficaPorDia({ dias }) {
  const [activo, setActivo] = useState(null);
  const marcas = marcasDelEje(Math.max(...dias.map(({ total }) => total)));
  const tope = marcas.at(-1) || 1;
  const dia = activo === null ? null : dias[activo];

  const alPulsarTecla = (e) => {
    const cambio = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!cambio) return;
    e.preventDefault();
    setActivo((i) => Math.min(dias.length - 1, Math.max(0, (i ?? dias.length - 1) + cambio)));
  };

  return (
    <div
      className="grafica"
      tabIndex={0}
      role="group"
      aria-label="Ganancia por día. Usa las flechas izquierda y derecha para recorrer los días."
      onKeyDown={alPulsarTecla}
      onFocus={(e) => {
        if (e.target.matches(':focus-visible')) setActivo(dias.length - 1);
      }}
      onBlur={() => setActivo(null)}
      onPointerLeave={() => setActivo(null)}
    >
      <div className="trazado">
        {marcas.map((marca) => (
          <div className="marca-eje" key={marca} style={{ bottom: `${(marca / tope) * 100}%` }}>
            <span>${COMPACTO.format(marca)}</span>
          </div>
        ))}
        <div className="columnas">
          {dias.map(({ fecha, total }, i) => (
            <div
              key={fecha}
              className={`columna ${i === activo ? 'activa' : ''}`}
              onPointerEnter={() => setActivo(i)}
            >
              <div className="relleno" style={{ height: `${(total / tope) * 100}%` }} />
              {/* Una fecha por semana, contando desde hoy. */}
              {(dias.length - 1 - i) % 7 === 0 && (
                <span className="fecha">{DIA_CORTO.format(aFecha(fecha))}</span>
              )}
            </div>
          ))}
        </div>
        {dia && (
          <div
            className="detalle"
            role="status"
            style={
              activo < dias.length / 2
                ? { left: `${((activo + 1) / dias.length) * 100}%` }
                : { right: `${(1 - activo / dias.length) * 100}%` }
            }
          >
            <strong>{formatearPrecio(dia.total)}</strong>
            <span>{contarPedidos(dia.pedidos)}</span>
            <span>{DIA_LARGO.format(aFecha(dia.fecha))}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function MasVendidos({ productos }) {
  if (productos.length === 0) return <p className="nota">Todavía no hay ventas en este periodo.</p>;
  const maximo = productos[0].unidades;
  return (
    <div className="table-responsive">
      <table className="table align-middle mas-vendidos">
        <thead>
          <tr>
            <th scope="col">Producto</th>
            <th scope="col">Unidades vendidas</th>
            <th scope="col" className="numero">
              Ganancia
            </th>
          </tr>
        </thead>
        <tbody>
          {productos.map(({ nombre, unidades, total }, i) => (
            <tr key={i}>
              <td>{nombre}</td>
              <td>
                <div className="barra-unidades">
                  <div style={{ width: `${(unidades / maximo) * 100}%` }} />
                  <span>{unidades}</span>
                </div>
              </td>
              <td className="numero">{formatearPrecio(total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Ventas() {
  const { datos, error } = usarConsulta(api.ventas, 15000);
  const [periodo, setPeriodo] = useState('mes');

  return (
    <>
      {error && <div className="alert alert-danger">{error}</div>}
      {!datos && !error && <p className="nota">Cargando ventas...</p>}
      {datos && (
        <>
          <div className="cifras">
            {Object.entries(PERIODOS).map(([clave, { titulo }]) => (
              <div key={clave}>
                <h2>{titulo}</h2>
                <p className="valor">{formatearPrecio(datos[clave].total)}</p>
                <p className="nota">
                  {contarPedidos(datos[clave].pedidos)}
                  {datos[clave].cancelados > 0 && `, ${datos[clave].cancelados} sin pagar`}
                </p>
              </div>
            ))}
          </div>
          <p className="nota">
            La ganancia es el total de los pedidos pagados, sin descontar costos. Los pedidos sin
            pagar quedan cancelados y no se suman. La semana empieza el lunes.
          </p>

          <section>
            <h2>Ganancia de los últimos {datos.por_dia.length} días</h2>
            <GraficaPorDia dias={datos.por_dia} />
            <details>
              <summary>Ver en una tabla</summary>
              <table className="table table-sm">
                <thead>
                  <tr>
                    <th scope="col">Día</th>
                    <th scope="col" className="numero">
                      Pedidos
                    </th>
                    <th scope="col" className="numero">
                      Ganancia
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {datos.por_dia.toReversed().map(({ fecha, total, pedidos }) => (
                    <tr key={fecha}>
                      <td>{DIA_LARGO.format(aFecha(fecha))}</td>
                      <td className="numero">{pedidos}</td>
                      <td className="numero">{formatearPrecio(total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </section>

          <section>
            <div className="encabezado-seccion">
              <h2>Lo más vendido</h2>
              <select
                className="form-select form-select-sm"
                aria-label="Periodo de lo más vendido"
                value={periodo}
                onChange={(e) => setPeriodo(e.target.value)}
              >
                {Object.entries(PERIODOS).map(([clave, { opcion }]) => (
                  <option key={clave} value={clave}>
                    {opcion}
                  </option>
                ))}
              </select>
            </div>
            <MasVendidos productos={datos[periodo].mas_vendidos} />
          </section>
        </>
      )}
    </>
  );
}
