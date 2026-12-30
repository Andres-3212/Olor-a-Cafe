import { Link } from 'react-router';

/** Sección principal con el texto y el producto destacado de cada página. */
export default function Portada({ titulo, texto, producto, verMenu = false }) {
  return (
    <main className="container">
      <section className="hero">
        <div className="hero-text">
          <h1>{titulo}</h1>
          <p>{texto}</p>
          <div className="cta-buttons">
            <Link to="/menu" className="btn btn-primary">
              Ordenar Ahora
              <img src="/imagenes/carrito.png" width="24" height="24" alt="" />
            </Link>
            {verMenu && (
              <Link to="/menu" className="btn btn-secondary">
                Ver menu
              </Link>
            )}
          </div>
        </div>
        <div className="product-showcase">
          <div className="product-card">
            <div className="product-name">{producto.nombre}</div>
            <div className="product-rating">
              {producto.puntuacion} <span className="star">⭐</span>
            </div>
            <div className="product-image">
              <img src={producto.imagen} alt={producto.nombre} />
            </div>
            <div className="product-precio">{producto.precio}</div>
          </div>
        </div>
      </section>
    </main>
  );
}
