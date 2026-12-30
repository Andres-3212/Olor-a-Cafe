import bootstrapIconsCss from 'bootstrap-icons/font/bootstrap-icons.css?inline';
import bootstrapCss from 'bootstrap/dist/css/bootstrap.min.css?inline';
import { Link } from 'react-router';
import PanelPedidos from '../componentes/PanelPedidos.jsx';
import { usarSesion } from '../contexto/sesion.jsx';
import panelPedidosCss from '../estilos/panelPedidos.css?inline';
import { usarEstilos } from '../usarEstilos.js';

const ESTILOS = [bootstrapCss, bootstrapIconsCss, panelPedidosCss];

/** Página principal de los administradores: los pedidos que tienen que alistar. */
export default function AdminPedidos() {
  usarEstilos(ESTILOS);
  const { cerrarSesion } = usarSesion();

  const salir = async () => {
    try {
      // RutaProtegida lleva a la página de inicio al quedar sin sesión.
      await cerrarSesion();
    } catch (error) {
      alert(error.message);
    }
  };

  return (
    <main className="container-fluid px-md-4">
      <title>Pedidos</title>
      <div className="d-flex justify-content-between flex-wrap align-items-center pt-3 pb-2 mb-3 border-bottom">
        <h1 className="h2">Pedidos</h1>
        <div className="btn-toolbar mb-2 mb-md-0">
          <Link to="/admin/productos" className="btn btn-sm btn-outline-secondary">
            <i className="bi bi-grid" /> Productos
          </Link>
          <button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={salir}>
            <i className="bi bi-box-arrow-right" /> Cerrar sesión
          </button>
        </div>
      </div>
      <PanelPedidos />
    </main>
  );
}
