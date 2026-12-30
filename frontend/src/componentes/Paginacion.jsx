import { Link } from 'react-router';

const PAGINAS = ['bebidas-frias-1', 'bebidas-frias-2', 'bebidas-frias-3', 'paquetes'];

function Flecha({ a, tipo, etiqueta, simbolo }) {
  return (
    <li>
      {a && (
        <Link to={`/menu/${a}`} className={`pagination-link pagination-${tipo}`} aria-label={etiqueta}>
          <span aria-hidden="true">{simbolo}</span>
        </Link>
      )}
    </li>
  );
}

/**
 * @param actual  Página de PAGINAS que se resalta.
 * @param quinta  Destino del número 5, que solo existe en algunas páginas.
 */
export default function Paginacion({ actual, quinta }) {
  const indice = PAGINAS.indexOf(actual);
  const numeros = quinta ? [...PAGINAS, quinta] : PAGINAS;
  return (
    <nav className="pagination-nav" aria-label="Paginación">
      <ul className="pagination-list">
        <Flecha a={PAGINAS[indice - 1]} tipo="previous" etiqueta="Anterior" simbolo="«" />
        {numeros.map((pagina, i) => (
          <li key={pagina}>
            <Link
              to={`/menu/${pagina}`}
              className={`pagination-link ${i === indice ? 'pagination-current' : ''}`}
              aria-current={i === indice ? 'page' : undefined}
            >
              {i + 1}
            </Link>
          </li>
        ))}
        <Flecha a={PAGINAS[indice + 1]} tipo="next" etiqueta="Siguiente" simbolo="»" />
      </ul>
    </nav>
  );
}
