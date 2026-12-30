import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { usarSesion } from '../contexto/sesion.jsx';

const avisoPara = (soloAdmin, soloDueno) => {
  if (soloDueno) return 'Debes iniciar sesión como dueño';
  return soloAdmin ? 'Debes iniciar sesión como administrador' : 'Debes iniciar sesión';
};

/** @param alSalir  Página a la que se va al cerrar la sesión desde esta ruta. */
export default function RutaProtegida({
  soloAdmin = false,
  soloDueno = false,
  alSalir = '/login',
  children,
}) {
  const { usuario, cargando } = usarSesion();
  const navegar = useNavigate();
  const { pathname } = useLocation();
  const teniaAcceso = useRef(false);
  const avisado = useRef(false);
  const permitido = Boolean(usuario) && (!soloAdmin || usuario.es_admin) && (!soloDueno || usuario.es_dueno);

  useEffect(() => {
    if (permitido) teniaAcceso.current = true;
    if (cargando || permitido || avisado.current) return;
    avisado.current = true;
    // Sin aviso si el usuario acaba de cerrar su sesión en esta misma página.
    if (!teniaAcceso.current) {
      alert(avisoPara(soloAdmin, soloDueno));
    }
    if (teniaAcceso.current) navegar(alSalir, { replace: true });
    else if (soloAdmin || soloDueno) navegar('/admin/login', { replace: true });
    else navegar('/login', { replace: true, state: { desde: pathname } });
  }, [cargando, permitido, soloAdmin, soloDueno, alSalir, navegar, pathname]);

  return permitido ? children : null;
}
