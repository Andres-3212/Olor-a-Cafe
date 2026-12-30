import { useEffect, useRef, useState } from 'react';
import { Autoplay } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import swiperCss from 'swiper/swiper-bundle.css?inline';
import { api } from '../api.js';
import Encabezado from '../componentes/Encabezado.jsx';
import Estrellas from '../componentes/Estrellas.jsx';
import GranosCafe from '../componentes/GranosCafe.jsx';
import ImagenConCorazon from '../componentes/ImagenConCorazon.jsx';
import Portada from '../componentes/Portada.jsx';
import { usarCarrito } from '../contexto/carrito.jsx';
import { usarExigirSesion, usarSesion } from '../contexto/sesion.jsx';
import movilCss from '../estilos/movil.css?inline';
import carritoCss from '../estilos/carrito.css?inline';
import styleCss from '../estilos/style.css?inline';
import existenciasCss from '../estilos/existencias.css?inline';
import opcionesCss from '../estilos/stylesopciones.css?inline';
import { formatearPrecio, textoExistencias } from '../formato.js';
import { usarEstilos } from '../usarEstilos.js';
import { usarListaGuardada } from '../usarListaGuardada.js';
import { usarProductos } from '../usarProductos.js';

const ESTILOS = [styleCss, opcionesCss, swiperCss, carritoCss, existenciasCss, movilCss];
const MODULOS_CARRUSEL = [Autoplay];
const AUTOPLAY = { delay: 2000, disableOnInteraction: false };
const PUNTOS_DE_CORTE = {
  600: { slidesPerView: 2, spaceBetween: 30 },
  991: { slidesPerView: 3 },
};

const PORTADA = {
  titulo: (
    <>
      Disfruta tu <span>coffee</span>
      <br />
      antes de clase
    </>
  ),
  texto: (
    <>
      Aumente su productividad y mejore su estado <br /> de ánimo con un vaso de café por <br /> la
      mañana
    </>
  ),
  producto: {
    nombre: 'Cappuccino',
    puntuacion: '4.8',
    precio: '$3,800',
    imagen: 'https://discountcoffee.mx/cdn/shop/products/Disenosintitulo-38.png?v=1645556502',
  },
};

function BotonComprar({ producto, className, children }) {
  const { agregar } = usarCarrito();
  return (
    <a
      href="#"
      className={className}
      aria-label={`Comprar ${producto.nombre}`}
      onClick={(e) => {
        e.preventDefault();
        agregar(producto);
      }}
    >
      {children}
    </a>
  );
}

function Populares({ productos, corazon }) {
  return (
    <Swiper
      className="mySwiper container"
      modules={MODULOS_CARRUSEL}
      slidesPerView={1}
      spaceBetween={80}
      grabCursor
      loop
      autoplay={AUTOPLAY}
      breakpoints={PUNTOS_DE_CORTE}
    >
      <div slot="container-start" className="containerp">
        <h1 className="left-align">
          Productos <span>Populares</span>
        </h1>
      </div>
      {productos.map((producto) => (
        <SwiperSlide key={producto.id}>
          <div className="image-container">
            <ImagenConCorazon producto={producto} {...corazon(producto)} />
          </div>
          <div className="swiper-txt">
            <div className="product1-info">
              <h3 className="product1-title">{producto.nombre}</h3>
              <p className="product1-price">{formatearPrecio(producto.precio)}</p>
            </div>
            <p className="existencias">{textoExistencias(producto.cantidad)}</p>
            <div className="buy-container">
              <Estrellas />
              <BotonComprar producto={producto} className="buy-btn">
                <img src="/imagenes/carrito.png" width="20" height="20" alt="" />
              </BotonComprar>
            </div>
          </div>
        </SwiperSlide>
      ))}
    </Swiper>
  );
}

function Temporada({ productos, corazon, alResenar }) {
  return (
    <section className="products">
      <div className="containerpt">
        <h2>
          Productos de <span>Temporada</span>
        </h2>
      </div>
      <div className="all-products">
        {productos.map((producto) => (
          <div className="product" key={producto.id}>
            <ImagenConCorazon producto={producto} {...corazon(producto)} />
            <div className="product-info">
              <h4 className="product-title">{producto.nombre}</h4>
              <p className="product-price">{formatearPrecio(producto.precio)}</p>
              <p className="existencias">{textoExistencias(producto.cantidad)}</p>
              <div className="button-container">
                <Estrellas />
                <BotonComprar producto={producto} className="buy-button cart-button">
                  <img src="/imagenes/carrito.png" alt="" className="carrito-icon" />
                </BotonComprar>{' '}
                <button
                  className="review-btn"
                  aria-label={`Dejar reseña para ${producto.nombre}`}
                  onClick={() => alResenar(producto.nombre)}
                >
                  <img
                    src="https://cdn-icons-png.flaticon.com/512/1380/1380370.png"
                    alt=""
                    className="review-icon"
                  />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function ModalResena({ producto, alCerrar, alCrear }) {
  const { mostrarError } = usarExigirSesion();
  const [texto, setTexto] = useState('');

  const enviar = async () => {
    if (!texto.trim()) {
      alert('Por favor, escribe una reseña antes de enviar.');
      return;
    }
    try {
      alCrear(await api.crearResena({ producto, texto }));
      alCerrar();
    } catch (error) {
      mostrarError(error);
    }
  };

  return (
    <div
      id="reviewModal"
      className="modal"
      style={{ display: 'flex' }}
      onClick={(e) => e.target === e.currentTarget && alCerrar()}
    >
      <div className="modal-content">
        <button className="close-btn" aria-label="Cerrar" onClick={alCerrar}>
          &times;
        </button>
        <h2>
          Deja tu Reseña para <span>{producto}</span>
        </h2>
        <textarea
          id="reviewText"
          placeholder="Escribe tu reseña aquí..."
          maxLength={1000}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        <button onClick={enviar}>Enviar Reseña</button>
      </div>
    </div>
  );
}

function Favoritos({ productos, alCerrar }) {
  const { agregar } = usarCarrito();
  const ventana = useRef(null);

  useEffect(() => {
    const cerrarSiEsFuera = (e) => {
      if (!ventana.current?.contains(e.target)) alCerrar();
    };
    // En fase de captura, para no recibir el mismo clic que abrió la ventana.
    document.addEventListener('click', cerrarSiEsFuera, true);
    return () => document.removeEventListener('click', cerrarSiEsFuera, true);
  }, [alCerrar]);

  return (
    <div id="optionsPopup" className="popup show" ref={ventana}>
      <h3>Favoritos</h3>
      <div id="favoritesList">
        {productos.length === 0 && <p>Marca un producto con el corazón</p>}
        {productos.map((producto) => (
          <button
            key={producto.id}
            title="Añadir al carrito"
            onClick={() => {
              agregar(producto);
              alCerrar();
            }}
          >
            ♥ {producto.nombre}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Inicio() {
  usarEstilos(ESTILOS);
  const populares = usarProductos('populares');
  const temporada = usarProductos('temporada');
  const [favoritos, setFavoritos] = usarListaGuardada('favoritos');
  const [verFavoritos, setVerFavoritos] = useState(false);
  const [resenando, setResenando] = useState(null);
  const [resenas, setResenas] = useState([]);
  const { usuario } = usarSesion();
  const { exigirSesion } = usarExigirSesion();

  useEffect(() => {
    api
      .resenas()
      .then(setResenas)
      .catch((error) => console.error('No se pudieron cargar las reseñas:', error));
  }, []);

  const eliminarResena = async (id) => {
    if (!confirm('¿Eliminar esta reseña?')) return;
    try {
      await api.eliminarResena(id);
      setResenas((actuales) => actuales.filter((resena) => resena.id !== id));
    } catch (error) {
      alert(error.message);
    }
  };

  const resenar = (producto) => {
    if (exigirSesion()) setResenando(producto);
  };

  const corazon = ({ id }) => ({
    esFavorito: favoritos.includes(id),
    alMarcar: () => {
      if (!exigirSesion()) return;
      setFavoritos((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));
    },
  });

  return (
    <>
      <title>Olor a Cafe Gourmet</title>
      <Encabezado alAbrirOpciones={() => setVerFavoritos(true)} />
      {verFavoritos && (
        <Favoritos
          productos={[...populares, ...temporada].filter(({ id }) => favoritos.includes(id))}
          alCerrar={() => setVerFavoritos(false)}
        />
      )}
      <Portada {...PORTADA} verMenu />

      {/* El carrusel en bucle necesita tener todos los productos al crearse. */}
      {populares.length > 0 && <Populares productos={populares} corazon={corazon} />}
      <Temporada productos={temporada} corazon={corazon} alResenar={resenar} />

      {resenando && (
        <ModalResena
          producto={resenando}
          alCerrar={() => setResenando(null)}
          alCrear={(resena) => setResenas((actuales) => [...actuales, resena])}
        />
      )}
      <div className="review-wrapper">
        <div className="review-container">
          <h2>Reseñas</h2>
          <ul id="review-list">
            {resenas.map((resena) => (
              <li key={resena.id}>
                {resena.producto}: {resena.texto}
                {usuario?.es_admin && (
                  <>
                    {' '}
                    <button type="button" onClick={() => eliminarResena(resena.id)}>
                      Eliminar
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <GranosCafe />
    </>
  );
}
