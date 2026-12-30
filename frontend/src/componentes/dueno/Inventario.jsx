import { useState } from 'react';
import { api } from '../../api.js';
import { estadoDe, formatearPrecio, nombreCompleto } from '../../formato.js';
import { usarConsulta } from '../../usarConsulta.js';
import { INTERVALO } from '../../usarProductos.js';

const COLUMNAS = [
  { titulo: 'Código', valor: (p) => p.id, numero: true },
  { titulo: 'Producto', valor: nombreCompleto },
  { titulo: 'Categoría', valor: (p) => p.categoria },
  { titulo: 'Precio', valor: (p) => p.precio, numero: true, mostrar: formatearPrecio },
  { titulo: 'Existencias', valor: (p) => p.cantidad, numero: true },
  {
    titulo: 'Valor total',
    valor: (p) => p.precio * p.cantidad,
    numero: true,
    mostrar: formatearPrecio,
  },
  { titulo: 'Estado', valor: (p) => estadoDe(p.cantidad).texto },
];
const ESTADOS = [0, 1, 100].map((cantidad) => estadoDe(cantidad).texto);

const comparar = (a, b) => (typeof a === 'number' ? a - b : a.localeCompare(b, 'es'));

function celdaCsv(valor) {
  if (typeof valor === 'number') return String(valor);
  // Excel ejecutaría como fórmula un texto que empiece así. También después de una coma
  // o un punto y coma: según el idioma, Excel separa ahí las celdas.
  const seguro = valor.replace(/[\t\r\n]+/g, ' ').replace(/(^|[,;])([\s"]*[=+\-@])/g, "$1'$2");
  return `"${seguro.replaceAll('"', '""')}"`;
}

function descargar(productos) {
  const filas = [
    COLUMNAS.map(({ titulo }) => celdaCsv(titulo)),
    ...productos.map((p) => COLUMNAS.map(({ valor }) => celdaCsv(valor(p)))),
  ];
  // Con punto y coma, que es el separador de Excel en español. La marca inicial (BOM)
  // hace que lea bien las tildes.
  const contenido = `\uFEFF${filas.map((fila) => fila.join(';')).join('\r\n')}\r\n`;
  const url = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  // "sv" escribe la fecha como 2026-03-18.
  enlace.download = `inventario-${new Date().toLocaleDateString('sv')}.csv`;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Inventario() {
  const { datos, error } = usarConsulta(api.productos, INTERVALO);
  const [filtros, setFiltros] = useState({ busqueda: '', categoria: '', estado: '' });
  const [orden, setOrden] = useState({ columna: 1, ascendente: true });

  const productos = datos ?? [];
  const categorias = [...new Set(productos.map((p) => p.categoria))].sort();
  const { valor } = COLUMNAS[orden.columna];
  const sentido = orden.ascendente ? 1 : -1;
  const visibles = productos
    .filter(
      (p) =>
        nombreCompleto(p).toLowerCase().includes(filtros.busqueda.trim().toLowerCase()) &&
        (!filtros.categoria || p.categoria === filtros.categoria) &&
        (!filtros.estado || estadoDe(p.cantidad).texto === filtros.estado),
    )
    .sort((a, b) => sentido * comparar(valor(a), valor(b)) || a.id - b.id);
  const sumar = (cantidadDe) => visibles.reduce((suma, p) => suma + cantidadDe(p), 0);

  const filtro = (nombre) => ({
    value: filtros[nombre],
    onChange: (e) => setFiltros((actuales) => ({ ...actuales, [nombre]: e.target.value })),
  });
  const ordenarPor = (columna) =>
    setOrden((actual) => ({
      columna,
      ascendente: actual.columna === columna ? !actual.ascendente : true,
    }));

  if (!datos && !error) return <p className="nota">Cargando inventario...</p>;
  return (
    <>
      {error && <div className="alert alert-danger">{error}</div>}
      <div className="filtros">
        <input
          type="search"
          className="form-control"
          placeholder="Buscar producto"
          aria-label="Buscar producto"
          {...filtro('busqueda')}
        />
        <select className="form-select" aria-label="Categoría" {...filtro('categoria')}>
          <option value="">Todas las categorías</option>
          {categorias.map((categoria) => (
            <option key={categoria}>{categoria}</option>
          ))}
        </select>
        <select className="form-select" aria-label="Estado" {...filtro('estado')}>
          <option value="">Todos los estados</option>
          {ESTADOS.map((estado) => (
            <option key={estado}>{estado}</option>
          ))}
        </select>
        <button
          type="button"
          className="btn btn-principal"
          disabled={visibles.length === 0}
          onClick={() => descargar(visibles)}
        >
          <i className="bi bi-download" /> Descargar para Excel
        </button>
      </div>

      <div className="hoja" tabIndex={0} role="region" aria-label="Hoja de inventario">
        <table>
          <thead>
            <tr className="letras" aria-hidden="true">
              <th />
              {COLUMNAS.map(({ titulo }, i) => (
                <th key={titulo}>{String.fromCharCode(65 + i)}</th>
              ))}
            </tr>
            <tr>
              <th className="fila" aria-label="Fila">
                1
              </th>
              {COLUMNAS.map(({ titulo, numero }, i) => {
                const activa = orden.columna === i;
                const direccion = orden.ascendente ? 'ascending' : 'descending';
                return (
                  <th key={titulo} scope="col" aria-sort={activa ? direccion : undefined}>
                    <button
                      type="button"
                      className={numero ? 'numero' : ''}
                      onClick={() => ordenarPor(i)}
                    >
                      {titulo}
                      <span aria-hidden="true">{activa && (orden.ascendente ? ' ▲' : ' ▼')}</span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visibles.map((p, fila) => (
              <tr key={p.id}>
                <th className="fila">{fila + 2}</th>
                {COLUMNAS.map(({ titulo, valor: valorDe, numero, mostrar = (v) => v }) => (
                  <td key={titulo} className={numero ? 'numero' : ''}>
                    {titulo === 'Estado' && (
                      <span className={`punto bg-${estadoDe(p.cantidad).color}`} />
                    )}
                    {mostrar(valorDe(p))}
                  </td>
                ))}
              </tr>
            ))}
            {visibles.length === 0 && (
              <tr>
                <th className="fila" />
                <td colSpan={COLUMNAS.length}>Ningún producto coincide con los filtros.</td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <th className="fila" />
              <td />
              <td>
                Total: {visibles.length} {visibles.length === 1 ? 'producto' : 'productos'}
              </td>
              <td />
              <td />
              <td className="numero">{sumar((p) => p.cantidad)}</td>
              <td className="numero">{formatearPrecio(sumar((p) => p.precio * p.cantidad))}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
