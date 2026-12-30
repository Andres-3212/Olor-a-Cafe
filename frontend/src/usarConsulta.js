import { useCallback, useEffect, useRef, useState } from 'react';
import { usarSesion } from './contexto/sesion.jsx';

/**
 * Datos de un panel, que se vuelven a pedir cada `intervalo` ms si la pestaña está visible.
 *
 * `consulta` debe ser siempre la misma función. Si una actualización falla se conservan
 * los datos anteriores y `error` explica por qué.
 */
export function usarConsulta(consulta, intervalo) {
  const { olvidarSesion } = usarSesion();
  const [estado, setEstado] = useState({ datos: null, error: null });
  const ultima = useRef(0);
  const alVencer = useRef(olvidarSesion);
  useEffect(() => {
    alVencer.current = olvidarSesion;
  });

  const actualizar = useCallback(async () => {
    const numero = ++ultima.current;
    try {
      const datos = await consulta();
      // Una respuesta atrasada no reemplaza a otra más reciente.
      if (numero === ultima.current) setEstado({ datos, error: null });
    } catch (error) {
      if (numero !== ultima.current) return;
      if (error.estado === 401) alVencer.current();
      else setEstado(({ datos }) => ({ datos, error: error.message }));
    }
  }, [consulta]);

  useEffect(() => {
    actualizar();
    const reloj = setInterval(() => {
      if (!document.hidden) actualizar();
    }, intervalo);
    return () => {
      clearInterval(reloj);
      ultima.current++;
    };
  }, [actualizar, intervalo]);

  return { ...estado, actualizar };
}
