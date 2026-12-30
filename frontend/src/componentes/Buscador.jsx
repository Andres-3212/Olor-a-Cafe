import { useEffect, useRef, useState } from 'react';
import { IconoBuscar } from './Iconos.jsx';

const SUGERENCIAS = [
  'Pastel de pollo', 'Cafe', 'Empanada', 'Cocacola', 'Hamburguesa', 'Granizado',
  'Limonada', 'Cerezada', 'Arepa de huevo', 'Jugo de mango', 'Salchipapa', 'Milo frio',
];

export default function Buscador() {
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const contenedor = useRef(null);

  useEffect(() => {
    const cerrarSiEsFuera = (e) => {
      if (!contenedor.current?.contains(e.target)) setAbierto(false);
    };
    document.addEventListener('click', cerrarSiEsFuera);
    return () => document.removeEventListener('click', cerrarSiEsFuera);
  }, []);

  const visibles =
    abierto && texto
      ? SUGERENCIAS.filter((s) => s.toLowerCase().includes(texto.toLowerCase()))
      : [];

  return (
    <div className="search-container" ref={contenedor}>
      <div className="search-bar">
        <input
          type="text"
          id="searchInput"
          placeholder="Buscar"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAbierto(true);
          }}
        />
        <button type="button" aria-label="Buscar">
          <IconoBuscar />
        </button>
      </div>
      <ul id="suggestions">
        {visibles.map((sugerencia) => (
          <li
            key={sugerencia}
            onClick={() => {
              setTexto(sugerencia);
              setAbierto(false);
            }}
          >
            {sugerencia}
          </li>
        ))}
      </ul>
    </div>
  );
}
