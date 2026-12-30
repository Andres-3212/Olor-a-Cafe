import { createContext, useContext, useState } from 'react';
import { api } from '../api.js';
import { nombreCompleto } from '../formato.js';
import { usarListaGuardada } from '../usarListaGuardada.js';
import { usarExigirSesion } from './sesion.jsx';

const ContextoCarrito = createContext(null);
export const usarCarrito = () => useContext(ContextoCarrito);

export function ProveedorCarrito({ children }) {
  const [articulos, setArticulos] = usarListaGuardada('carrito');
  const [abierto, setAbierto] = useState(false);
  const { exigirSesion } = usarExigirSesion();

  const agregar = (producto) => {
    if (!exigirSesion()) return;
    const enCarrito = articulos.filter(({ id }) => id === producto.id).length;
    if (enCarrito >= producto.cantidad) {
      alert(
        producto.cantidad === 0
          ? `${nombreCompleto(producto)} está agotado`
          : `Unidades disponibles de ${nombreCompleto(producto)}: ${producto.cantidad}`,
      );
      return;
    }
    const articulo = { id: producto.id, nombre: nombreCompleto(producto), precio: producto.precio };
    setArticulos((actuales) => [...actuales, articulo]);
    setAbierto(true);
  };

  /**
   * Añade los productos de un pedido anterior, con los precios de hoy y hasta donde
   * alcancen las existencias. Devuelve si añadió alguno y qué faltó.
   */
  const repetir = (lineas, productos) => {
    const pedidas = new Map();
    for (const { producto_id, nombre, cantidad } of lineas) {
      const clave = producto_id ?? nombre;
      const anterior = pedidas.get(clave)?.cantidad ?? 0;
      pedidas.set(clave, { producto_id, nombre, cantidad: anterior + cantidad });
    }
    const nuevos = [];
    const faltantes = [];
    for (const { producto_id, nombre, cantidad } of pedidas.values()) {
      const producto = productos.find(({ id }) => id === producto_id);
      if (!producto) {
        faltantes.push(`${nombre} ya no está disponible`);
        continue;
      }
      const enCarrito = articulos.filter(({ id }) => id === producto_id).length;
      const caben = Math.max(0, Math.min(cantidad, producto.cantidad - enCarrito));
      const articulo = { id: producto_id, nombre: nombreCompleto(producto), precio: producto.precio };
      for (let i = 0; i < caben; i++) nuevos.push(articulo);
      if (producto.cantidad === 0) faltantes.push(`${articulo.nombre} está agotado`);
      else if (caben < cantidad) {
        faltantes.push(`Unidades disponibles de ${articulo.nombre}: ${producto.cantidad}`);
      }
    }
    if (nuevos.length > 0) {
      setArticulos((actuales) => [...actuales, ...nuevos]);
      // Si faltó algo queda cerrado: en un celular taparía el aviso.
      setAbierto(faltantes.length === 0);
    }
    return { agregado: nuevos.length > 0, faltantes };
  };

  const quitar = (indice) =>
    setArticulos((actuales) => actuales.filter((_, i) => i !== indice));

  // Los artículos se conservan hasta que se aprueba el pago, por si hay que repetirlo.
  const confirmarPedido = async () => {
    const cantidades = new Map();
    for (const { id } of articulos) cantidades.set(id, (cantidades.get(id) ?? 0) + 1);
    const pedido = await api.crearPedido(
      [...cantidades].map(([producto_id, cantidad]) => ({ producto_id, cantidad })),
    );
    setAbierto(false);
    return pedido;
  };

  return (
    <ContextoCarrito
      value={{
        articulos,
        total: articulos.reduce((suma, { precio }) => suma + precio, 0),
        abierto,
        alternar: () => setAbierto((valor) => !valor),
        cerrar: () => setAbierto(false),
        agregar,
        repetir,
        quitar,
        confirmarPedido,
        vaciar: () => setArticulos([]),
      }}
    >
      {children}
    </ContextoCarrito>
  );
}
