import { Navigate, useParams } from 'react-router';
import swiperCss from 'swiper/swiper-bundle.css?inline';
import Encabezado from '../componentes/Encabezado.jsx';
import GranosCafe from '../componentes/GranosCafe.jsx';
import { IconoCarrito } from '../componentes/Iconos.jsx';
import Paginacion from '../componentes/Paginacion.jsx';
import Portada from '../componentes/Portada.jsx';
import { usarCarrito } from '../contexto/carrito.jsx';
import { PAGINAS_MENU } from '../datos/paginasMenu.jsx';
import movilCss from '../estilos/movil.css?inline';
import carritoCss from '../estilos/carrito.css?inline';
import paginacionCss from '../estilos/paginacion.css?inline';
import menuCss from '../estilos/styleMenu.css?inline';
import opcionesCss from '../estilos/stylesopciones.css?inline';
import { formatearPrecio, textoExistencias } from '../formato.js';
import { usarEstilos } from '../usarEstilos.js';
import { usarProductos } from '../usarProductos.js';

const ESTILOS = [menuCss, paginacionCss, opcionesCss, swiperCss, carritoCss, movilCss];

function TarjetaProducto({ producto, tamanoIcono }) {
  const { agregar } = usarCarrito();
  return (
    <div className="menu-card">
      <div className="card-image">
        <img src={producto.imagen || undefined} alt={producto.nombre} />
        <div className="image-overlay" />
      </div>
      <div className="card-content">
        <div className="card-info">
          <h3>{producto.nombre}</h3>
          <p className="price">{formatearPrecio(producto.precio)}</p>
          {producto.presentacion && <p className="description">{producto.presentacion}</p>}
          <p className="description">{textoExistencias(producto.cantidad)}</p>
        </div>
        <button
          className="cart-button"
          aria-label={`Añadir ${producto.nombre} al carrito`}
          onClick={() => agregar(producto)}
        >
          <IconoCarrito tamano={tamanoIcono} />
        </button>
      </div>
    </div>
  );
}

function PaginaMenu({ slug, pagina }) {
  usarEstilos(ESTILOS);
  const productos = usarProductos(slug);
  const paginacion = <Paginacion {...pagina.paginacion} />;

  return (
    <>
      <title>Olor a Cafe Gourmet</title>
      <Encabezado ultimoEnlace={pagina.ultimoEnlace} />
      <Portada {...pagina.portada} />
      <div className="container-bebidas">
        <h1 className="menu-title">{pagina.encabezado}</h1>
        <div className="menu-grid">
          {productos.map((producto, i) => (
            // Un producto puede aparecer dos veces en la misma página.
            <TarjetaProducto key={i} producto={producto} tamanoIcono={pagina.tamanoIcono ?? 20} />
          ))}
          {pagina.paginacionEnCuadricula && paginacion}
        </div>
      </div>
      {!pagina.paginacionEnCuadricula && paginacion}
      <GranosCafe />
    </>
  );
}

export default function Menu() {
  const { pagina: slug } = useParams();
  if (!Object.hasOwn(PAGINAS_MENU, slug)) return <Navigate to="/menu" replace />;
  return <PaginaMenu slug={slug} pagina={PAGINAS_MENU[slug]} />;
}
