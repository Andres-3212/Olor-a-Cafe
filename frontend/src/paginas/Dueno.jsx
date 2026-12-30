import bootstrapIconsCss from 'bootstrap-icons/font/bootstrap-icons.css?inline';
import bootstrapCss from 'bootstrap/dist/css/bootstrap.min.css?inline';
import { Link, Navigate, NavLink, useParams } from 'react-router';
import Inventario from '../componentes/dueno/Inventario.jsx';
import Personal from '../componentes/dueno/Personal.jsx';
import Ventas from '../componentes/dueno/Ventas.jsx';
import PanelPedidos from '../componentes/PanelPedidos.jsx';
import { usarSesion } from '../contexto/sesion.jsx';
import duenoCss from '../estilos/dueno.css?inline';
import panelPedidosCss from '../estilos/panelPedidos.css?inline';
import { usarEstilos } from '../usarEstilos.js';

const ESTILOS = [bootstrapCss, bootstrapIconsCss, duenoCss, panelPedidosCss];

const PANELES = {
  ventas: { titulo: 'Ventas', icono: 'graph-up', Panel: Ventas },
  pedidos: { titulo: 'Pedidos', icono: 'receipt', Panel: PanelPedidos },
  personal: { titulo: 'Personal', icono: 'people', Panel: Personal },
  inventario: { titulo: 'Inventario', icono: 'table', Panel: Inventario },
};

/** Panel del superusuario. */
export default function Dueno() {
  usarEstilos(ESTILOS);
  const { usuario, cerrarSesion } = usarSesion();
  const { panel } = useParams();
  if (!Object.hasOwn(PANELES, panel)) return <Navigate to="/dueno/ventas" replace />;
  const { titulo, Panel } = PANELES[panel];

  const salir = async () => {
    try {
      // RutaProtegida lleva a la página de inicio al quedar sin sesión.
      await cerrarSesion();
    } catch (error) {
      alert(error.message);
    }
  };

  return (
    <div className="panel-dueno">
      <title>{`${titulo} - Panel del dueño`}</title>
      <nav className="barra" aria-label="Paneles">
        <Link to="/" className="marca">
          <img src="/imagenes/logo-olor-a-cafe.png" alt="Olor a Café Gourmet" />
        </Link>
        <div className="paneles">
          {Object.entries(PANELES).map(([ruta, { titulo: texto, icono }]) => (
            <NavLink key={ruta} to={`/dueno/${ruta}`}>
              <i className={`bi bi-${icono}`} /> {texto}
            </NavLink>
          ))}
          <Link to="/admin/productos">
            <i className="bi bi-pencil-square" /> Editar productos
          </Link>
        </div>
        <div className="cuenta">
          <span>{usuario.nombre}</span>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={salir}>
            Cerrar sesión
          </button>
        </div>
      </nav>
      <main>
        <h1>{titulo}</h1>
        <Panel />
      </main>
    </div>
  );
}
