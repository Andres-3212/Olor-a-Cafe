import { useEffect, useState } from 'react';
import { api } from './api.js';

// Cada consulta gasta la cuota gratuita de Vercel.
export const INTERVALO = 30_000;

/**
 * Productos de una página del menú; lista vacía mientras cargan.
 *
 * Se vuelven a consultar cada 30 segundos y al regresar a la pestaña, para
 * que los cambios del panel de administración aparezcan sin recargar.
 */
export function usarProductos(pagina) {
  const [resultado, setResultado] = useState({ pagina, productos: [] });

  useEffect(() => {
    let vigente = true;
    let consultando = false;
    let anterior = null;

    const consultar = async () => {
      if (consultando) return;
      consultando = true;
      try {
        const productos = await api.menu(pagina);
        const actual = JSON.stringify(productos);
        // Sin cambios no se vuelve a dibujar la página (ni se mueve el carrusel).
        if (vigente && actual !== anterior) {
          anterior = actual;
          setResultado({ pagina, productos });
        }
      } catch (error) {
        console.error(`No se pudo cargar "${pagina}":`, error);
      } finally {
        consultando = false;
      }
    };
    const consultarSiVisible = () => {
      if (!document.hidden) consultar();
    };

    consultar();
    const reloj = setInterval(consultarSiVisible, INTERVALO);
    document.addEventListener('visibilitychange', consultarSiVisible);
    return () => {
      vigente = false;
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', consultarSiVisible);
    };
  }, [pagina]);

  // Al cambiar de página no se muestran los productos de la anterior.
  return resultado.pagina === pagina ? resultado.productos : [];
}
