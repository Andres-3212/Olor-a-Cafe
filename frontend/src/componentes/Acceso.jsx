import fontAwesomeCss from '@fortawesome/fontawesome-free/css/all.min.css?inline';
import { Link } from 'react-router';
import loginCss from '../estilos/login.css?inline';
import { usarEstilos } from '../usarEstilos.js';
import { IconoBuscar, IconoCampana, IconoCarrito, IconoOpciones, IconoUsuario } from './Iconos.jsx';

// Piezas comunes de las páginas de inicio de sesión y recuperación de contraseña.

const ESTILOS = [loginCss, fontAwesomeCss];
const LOGO = '/imagenes/logo-olor-a-cafe.png';

function EncabezadoLogin() {
  return (
    <header>
      <nav className="container-nav">
        <Link to="/">
          <img src={LOGO} alt="logo olor a cafe" className="logo" />
        </Link>
        <div className="nav-links">
          <Link to="/menu">Nuestros Productos</Link>
          <Link to="/pedidos">Pedidos</Link>
        </div>
        <div className="search-bar">
          <input type="text" placeholder="Buscar" />{' '}
          <button type="button" aria-label="Buscar">
            <IconoBuscar />
          </button>
        </div>
        <div className="icons">
          <a href="#" aria-label="Perfil de usuario">
            <IconoUsuario />
          </a>
          <Link to="/estado-pedido" aria-label="Notificaciones">
            <IconoCampana />
          </Link>
          <a href="#" aria-label="Carrito de compras">
            <IconoCarrito />
          </a>
          <a href="#" aria-label="opciones">
            <IconoOpciones />
          </a>
        </div>
      </nav>
    </header>
  );
}

export function Campo({ icono, ...input }) {
  return (
    <div className="input-field">
      <i className={`fas ${icono}`} />
      <input {...input} />
    </div>
  );
}

// Las mismas reglas que aplica el backend (schemas.py).
export const REGLAS_CONTRASENA = {
  required: true,
  maxLength: 200,
  pattern: String.raw`(?=.*\p{Lu})(?=.*[0-9])(?=.*[^\p{L}\p{N}\s]).{8,}`,
  title: 'Al menos 8 caracteres, una mayúscula, un número y un carácter especial',
};

export const Logo = () => <img src={LOGO} alt="logo" width="300" height="90" />;

/** Ejecuta `accion` con los datos del formulario y muestra el error si falla. */
export const alEnviar = (accion) => async (e) => {
  e.preventDefault();
  try {
    await accion(Object.fromEntries(new FormData(e.currentTarget)));
  } catch (error) {
    alert(error.message);
  }
};

/**
 * Encabezado, formularios y paneles laterales.
 *
 * @param registrando  Muestra el segundo formulario y el panel derecho.
 */
export function PaginaAcceso({ registrando = false, panelIzquierdo, panelDerecho, children }) {
  usarEstilos(ESTILOS);
  return (
    <>
      <title>Olor a cafe Gourmet</title>
      <EncabezadoLogin />
      <div className={`container ${registrando ? 'sign-up-mode' : ''}`}>
        <div className="forms-container">
          <div className="signin-signup">{children}</div>
        </div>
        <div className="panels-container">
          <div className="panel left-panel">
            <div className="content">{panelIzquierdo}</div>
          </div>
          {panelDerecho && (
            <div className="panel right-panel">
              <div className="content">{panelDerecho}</div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
