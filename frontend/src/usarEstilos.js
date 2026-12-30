import { useInsertionEffect } from 'react';

/**
 * Aplica hojas de estilo solo mientras la página está montada.
 *
 * Cada página del sitio usa una combinación distinta de CSS con selectores que
 * chocan entre sí (.container, .card, .btn, h3...). Por eso se importan como
 * texto (`?inline`) y se activan por página, en el orden recibido, en lugar de
 * importarse globalmente. `hojas` debe ser una constante del módulo.
 */
export function usarEstilos(hojas) {
  useInsertionEffect(() => {
    const etiquetas = hojas.map((css) => {
      const etiqueta = document.createElement('style');
      etiqueta.textContent = css;
      document.head.append(etiqueta);
      return etiqueta;
    });
    return () => etiquetas.forEach((etiqueta) => etiqueta.remove());
  }, [hojas]);
}
