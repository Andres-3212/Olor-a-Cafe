import { Link } from 'react-router';
import { usarCarrito } from '../contexto/carrito.jsx';
import Buscador from './Buscador.jsx';
import Carrito from './Carrito.jsx';
import { IconoCampana, IconoCarrito, IconoOpciones } from './Iconos.jsx';
import MenuUsuario from './MenuUsuario.jsx';

const sinNavegar = (accion) => (e) => {
  e.preventDefault();
  accion?.();
};

/**
 * Encabezado fijo y menú del carrito.
 *
 * @param ultimoEnlace  Enlace de navegación adicional ({ texto, a }), si la página lo tiene.
 * @param alAbrirOpciones  Acción del icono de opciones, si la página la tiene.
 */
export default function Encabezado({ ultimoEnlace, alAbrirOpciones }) {
  const { alternar } = usarCarrito();

  return (
    <>
      <header>
        <nav className="container">
          <Link to="/">
            <img src="/imagenes/logo-olor-a-cafe.png" alt="logo olor a cafe" className="logo" />
          </Link>
          <div className="nav-links">
            <Link to="/">Inicio</Link>
            <Link to="/menu">Nuestros Productos</Link>
            <Link to="/pedidos">Pedidos</Link>
            {ultimoEnlace && <Link to={ultimoEnlace.a}>{ultimoEnlace.texto}</Link>}
          </div>

          <Buscador />

          <div className="icons">
            <MenuUsuario />
            <Link to="/estado-pedido" aria-label="Notificaciones">
              <IconoCampana />
            </Link>
            <a href="#" aria-label="Carrito" onClick={sinNavegar(alternar)}>
              <IconoCarrito />
            </a>
            <a href="#" aria-label="Opciones" onClick={sinNavegar(alAbrirOpciones)}>
              <IconoOpciones />
            </a>
          </div>
        </nav>
      </header>
      <Carrito />
    </>
  );
}
