import bootstrapIconsCss from 'bootstrap-icons/font/bootstrap-icons.css?inline';
import bootstrapCss from 'bootstrap/dist/css/bootstrap.min.css?inline';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import ModalBootstrap from '../componentes/ModalBootstrap.jsx';
import { usarSesion } from '../contexto/sesion.jsx';
import adminCss from '../estilos/admin.css?inline';
import { estadoDe, nombreCompleto } from '../formato.js';
import { usarEstilos } from '../usarEstilos.js';
import { INTERVALO } from '../usarProductos.js';

const ESTILOS = [bootstrapCss, bootstrapIconsCss, adminCss];

const TODOS = 'TODOS LOS PRODUCTOS';
const ICONOS = {
  [TODOS]: 'grid',
  'BEBIDAS CALIENTES': 'cup-hot',
  'BEBIDAS FRIAS': 'cup-straw',
  'COMIDA DE LA CASA': 'house',
  PAQUETES: 'box',
};
const CATEGORIAS = Object.keys(ICONOS).filter((categoria) => categoria !== TODOS);

const FILTROS = { categoria: TODOS, busqueda: '', orden: 'name', ascendente: true };
const PRODUCTO_VACIO = {
  nombre: '',
  descripcion: '',
  precio: '',
  cantidad: '',
  categoria: CATEGORIAS[0],
  imagen: '',
};

function filtrar(productos, { categoria, busqueda, orden, ascendente }) {
  const texto = busqueda.toLowerCase();
  const comparar =
    orden === 'name'
      ? (a, b) => nombreCompleto(a).localeCompare(nombreCompleto(b))
      : (a, b) => a.precio - b.precio;
  return productos
    .filter(
      (p) =>
        (categoria === TODOS || p.categoria === categoria) &&
        (nombreCompleto(p).toLowerCase().includes(texto) ||
          p.descripcion.toLowerCase().includes(texto)),
    )
    .sort((a, b) => (ascendente ? comparar(a, b) : comparar(b, a)));
}

function BarraCategorias({ seleccionada, alSeleccionar }) {
  return (
    <nav className="col-md-3 col-lg-2 d-md-block bg-light sidebar collapse">
      <div className="position-sticky pt-3">
        <div className="d-flex align-items-center mb-3 mb-md-0 me-md-auto link-dark text-decoration-none">
          <i className="bi bi-cup-hot me-2" />
          <span className="fs-4">Café Admin</span>
        </div>
        <hr />
        <ul className="nav flex-column">
          {Object.entries(ICONOS).map(([categoria, icono]) => (
            <li className="nav-item" key={categoria}>
              <a
                className={`nav-link ${categoria === seleccionada ? 'active' : ''}`}
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  alSeleccionar(categoria);
                }}
              >
                <i className={`bi bi-${icono} me-2`} /> {categoria}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}

function TarjetaProducto({ producto, alEditar, alEliminar }) {
  const estado = estadoDe(producto.cantidad);
  const nombre = nombreCompleto(producto);
  return (
    <div className="col">
      <div className="card h-100">
        <img
          src={producto.imagen || undefined}
          className="card-img-top product-image"
          alt={nombre}
          loading="lazy"
        />
        <div className="card-body">
          <h5 className="card-title">{nombre}</h5>
          <p className="card-text">{producto.descripcion}</p>
          <p className="card-text">
            <strong>Precio:</strong> ${producto.precio.toFixed(2)}
          </p>
          <p className="card-text">
            <strong>Cantidad:</strong> {producto.cantidad}
          </p>
          <p className="card-text">
            <strong>Categoría:</strong> {producto.categoria}
          </p>
          <div className="d-flex justify-content-between">
            <span className={`badge bg-${estado.color} status-badge`}>{estado.texto}</span>
            <div>
              <button className="btn btn-sm btn-outline-primary" onClick={alEditar}>
                Editar
              </button>{' '}
              <button className="btn btn-sm btn-outline-danger" onClick={alEliminar}>
                Eliminar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FormularioProducto({ valores, alCambiar, alEnviar }) {
  const campo = (nombre) => ({
    id: `producto-${nombre}`,
    name: nombre,
    required: true,
    value: valores[nombre],
    onChange: (e) => alCambiar({ ...valores, [nombre]: e.target.value }),
  });
  const etiqueta = (nombre, texto) => (
    <label htmlFor={`producto-${nombre}`} className="form-label">
      {texto}
    </label>
  );

  return (
    <form id="formularioProducto" onSubmit={alEnviar}>
      <div className="mb-3">
        {etiqueta('nombre', 'Nombre')}
        <input type="text" className="form-control" maxLength={100} {...campo('nombre')} />
      </div>
      <div className="mb-3">
        {etiqueta('descripcion', 'Descripción')}
        <textarea className="form-control" rows={3} maxLength={500} {...campo('descripcion')} />
      </div>
      <div className="mb-3">
        {etiqueta('precio', 'Precio')}
        <input type="number" className="form-control" min="0" step="1" {...campo('precio')} />
      </div>
      <div className="mb-3">
        {etiqueta('cantidad', 'Cantidad')}
        <input type="number" className="form-control" min="0" step="1" {...campo('cantidad')} />
      </div>
      <div className="mb-3">
        {etiqueta('categoria', 'Categoría')}
        <select className="form-select" {...campo('categoria')}>
          {CATEGORIAS.map((categoria) => (
            <option key={categoria}>{categoria}</option>
          ))}
        </select>
      </div>
      <div className="mb-3">
        {etiqueta('imagen', 'URL de la imagen')}
        {/* type="text": también se aceptan rutas del sitio, como /imagenes/qr.jpg */}
        <input type="text" className="form-control" maxLength={2000} {...campo('imagen')} />
      </div>
    </form>
  );
}

export default function Admin() {
  usarEstilos(ESTILOS);
  const { usuario, cerrarSesion } = usarSesion();
  const [productos, setProductos] = useState([]);
  const [filtros, setFiltros] = useState(FILTROS);
  // El contenido se conserva al cerrar para que no cambie durante la animación.
  const [edicion, setEdicion] = useState({ abierta: false, id: null, valores: PRODUCTO_VACIO });
  const [borrado, setBorrado] = useState({ abierto: false, id: null });

  const cambiarFiltro = (cambio) => setFiltros((actuales) => ({ ...actuales, ...cambio }));
  const cerrarEdicion = () => setEdicion((actual) => ({ ...actual, abierta: false }));
  const cerrarBorrado = () => setBorrado((actual) => ({ ...actual, abierto: false }));

  useEffect(() => {
    api
      .productos()
      .then(setProductos)
      .catch((error) => alert(error.message));
    // Las existencias bajan con cada pedido.
    const reloj = setInterval(() => {
      if (document.hidden) return;
      api
        .productos()
        .then(setProductos)
        .catch((error) => console.error('No se pudieron actualizar los productos:', error));
    }, INTERVALO);
    return () => clearInterval(reloj);
  }, []);

  const salir = async () => {
    try {
      // RutaProtegida lleva a la página de inicio al quedar sin sesión.
      await cerrarSesion();
    } catch (error) {
      alert(error.message);
    }
  };

  const editar = (producto) => {
    const valores = Object.fromEntries(
      Object.keys(PRODUCTO_VACIO).map((campo) => [campo, producto[campo]]),
    );
    setEdicion({
      abierta: true,
      id: producto.id,
      valores,
      cantidadInicial: producto.cantidad,
    });
  };

  const guardar = async (e) => {
    e.preventDefault();
    const { id, valores } = edicion;
    const datos = {
      ...valores,
      precio: Number(valores.precio),
      cantidad: Number(valores.cantidad),
    };
    // Si no se tocó la cantidad no se envía, para no deshacer lo que hayan
    // descontado los pedidos desde que se abrió el formulario.
    if (id !== null && datos.cantidad === edicion.cantidadInicial) delete datos.cantidad;
    try {
      if (id === null) {
        const creado = await api.crearProducto(datos);
        setProductos((actuales) => [...actuales, creado]);
      } else {
        const editado = await api.editarProducto(id, datos);
        setProductos((actuales) => actuales.map((p) => (p.id === id ? editado : p)));
      }
      cerrarEdicion();
    } catch (error) {
      alert(error.message);
    }
  };

  const eliminar = async () => {
    try {
      await api.eliminarProducto(borrado.id);
      setProductos((actuales) => actuales.filter((p) => p.id !== borrado.id));
      cerrarBorrado();
    } catch (error) {
      alert(error.message);
    }
  };

  return (
    <>
      <title>Sistema de Gestión de Productos</title>
      <div className="container-fluid">
        <div className="row">
          <BarraCategorias
            seleccionada={filtros.categoria}
            alSeleccionar={(categoria) => cambiarFiltro({ categoria })}
          />
          <main className="col-md-9 ms-sm-auto col-lg-10 px-md-4">
            <div className="d-flex justify-content-between flex-wrap flex-md-nowrap align-items-center pt-3 pb-2 mb-3 border-bottom">
              <h1 className="h2">Productos</h1>
              <div className="btn-toolbar mb-2 mb-md-0">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary me-2"
                  onClick={() => setFiltros(FILTROS)}
                >
                  <i className="bi bi-arrow-repeat" /> Restablecer filtros
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setEdicion({ abierta: true, id: null, valores: PRODUCTO_VACIO })}
                >
                  Agregar Producto
                </button>
                <Link to="/admin/pedidos" className="btn btn-sm btn-primary ms-2">
                  <i className="bi bi-receipt" /> Pedidos
                </Link>
                {usuario.es_dueno && (
                  <Link to="/dueno" className="btn btn-sm btn-outline-secondary ms-2">
                    <i className="bi bi-graph-up" /> Panel del dueño
                  </Link>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger ms-2"
                  onClick={salir}
                >
                  <i className="bi bi-box-arrow-right" /> Cerrar sesión
                </button>
              </div>
            </div>

            <div className="row mb-3">
              <div className="col-md-6">
                <input
                  type="search"
                  className="form-control"
                  placeholder="Buscar productos..."
                  value={filtros.busqueda}
                  onChange={(e) => cambiarFiltro({ busqueda: e.target.value })}
                />
              </div>
              <div className="col-md-3">
                <select
                  className="form-select"
                  aria-label="Ordenar por"
                  value={filtros.orden}
                  onChange={(e) => cambiarFiltro({ orden: e.target.value })}
                >
                  <option value="name">Ordenar por: Nombre</option>
                  <option value="price">Ordenar por: Precio</option>
                </select>
              </div>
              <div className="col-md-3">
                <button
                  className="btn btn-outline-secondary w-100"
                  onClick={() => cambiarFiltro({ ascendente: !filtros.ascendente })}
                >
                  {filtros.ascendente ? 'Ascendente' : 'Descendente'}
                </button>
              </div>
            </div>

            <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-4">
              {filtrar(productos, filtros).map((producto) => (
                <TarjetaProducto
                  key={producto.id}
                  producto={producto}
                  alEditar={() => editar(producto)}
                  alEliminar={() => setBorrado({ abierto: true, id: producto.id })}
                />
              ))}
            </div>
          </main>
        </div>
      </div>

      <ModalBootstrap
        abierto={edicion.abierta}
        alCerrar={cerrarEdicion}
        titulo={edicion.id === null ? 'Agregar Producto' : 'Editar Producto'}
        pie={
          <button type="submit" form="formularioProducto" className="btn btn-primary">
            Guardar cambios
          </button>
        }
      >
        <FormularioProducto
          valores={edicion.valores}
          alCambiar={(valores) => setEdicion((actual) => ({ ...actual, valores }))}
          alEnviar={guardar}
        />
      </ModalBootstrap>

      <ModalBootstrap
        abierto={borrado.abierto}
        alCerrar={cerrarBorrado}
        titulo="Confirmar eliminación"
        pie={
          <button type="button" className="btn btn-danger" onClick={eliminar}>
            Eliminar
          </button>
        }
      >
        ¿Estás seguro de que quieres eliminar este producto? Esta acción no se puede deshacer.
      </ModalBootstrap>
    </>
  );
}
