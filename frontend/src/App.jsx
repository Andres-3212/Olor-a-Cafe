import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import RutaProtegida from './componentes/RutaProtegida.jsx';
import EstadoPedido from './paginas/EstadoPedido.jsx';
import Inicio from './paginas/Inicio.jsx';
import Menu from './paginas/Menu.jsx';
import MisPedidos from './paginas/MisPedidos.jsx';

// Se cargan aparte porque traen hojas de estilo grandes (Bootstrap, Font Awesome).
const Admin = lazy(() => import('./paginas/Admin.jsx'));
const AdminPedidos = lazy(() => import('./paginas/AdminPedidos.jsx'));
const Dueno = lazy(() => import('./paginas/Dueno.jsx'));
const Login = lazy(() => import('./paginas/Login.jsx'));
const LoginAdmin = lazy(() => import('./paginas/LoginAdmin.jsx'));
const Recuperar = lazy(() => import('./paginas/Recuperar.jsx'));
const Restablecer = lazy(() => import('./paginas/Restablecer.jsx'));
const Cuenta = lazy(() => import('./paginas/Cuenta.jsx'));
const Pago = lazy(() => import('./paginas/Pago.jsx'));

export default function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    // Con llaves: scrollTo devuelve una promesa en navegadores recientes y
    // React la tomaría por una función de limpieza.
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <Suspense>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route
          path="/principal"
          element={
            <RutaProtegida>
              <Inicio />
            </RutaProtegida>
          }
        />
        <Route path="/menu" element={<Navigate to="/menu/bebidas-frias-1" replace />} />
        <Route path="/menu/:pagina" element={<Menu />} />
        <Route
          path="/cuenta"
          element={
            <RutaProtegida>
              <Cuenta />
            </RutaProtegida>
          }
        />
        <Route
          path="/pago/:id?"
          element={
            <RutaProtegida>
              <Pago />
            </RutaProtegida>
          }
        />
        <Route
          path="/pedidos"
          element={
            <RutaProtegida>
              <MisPedidos />
            </RutaProtegida>
          }
        />
        <Route
          path="/estado-pedido"
          element={
            <RutaProtegida>
              <EstadoPedido />
            </RutaProtegida>
          }
        />
        <Route path="/login" element={<Login />} />
        <Route path="/recuperar" element={<Recuperar />} />
        <Route path="/restablecer" element={<Restablecer />} />
        <Route path="/admin/login" element={<LoginAdmin />} />
        <Route path="/admin" element={<Navigate to="/admin/pedidos" replace />} />
        <Route
          path="/admin/productos"
          element={
            <RutaProtegida soloAdmin alSalir="/">
              <Admin />
            </RutaProtegida>
          }
        />
        <Route
          path="/admin/pedidos"
          element={
            <RutaProtegida soloAdmin alSalir="/">
              <AdminPedidos />
            </RutaProtegida>
          }
        />
        <Route path="/dueno" element={<Navigate to="/dueno/ventas" replace />} />
        <Route
          path="/dueno/:panel"
          element={
            <RutaProtegida soloDueno alSalir="/">
              <Dueno />
            </RutaProtegida>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
