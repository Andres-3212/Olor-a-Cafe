async function pedir(ruta, metodo = 'GET', cuerpo) {
  let respuesta;
  try {
    respuesta = await fetch(`/api${ruta}`, {
      method: metodo,
      headers: cuerpo && { 'Content-Type': 'application/json' },
      body: cuerpo && JSON.stringify(cuerpo),
    });
  } catch {
    throw new Error('No se pudo conectar con el servidor');
  }
  if (respuesta.status === 204) return null;

  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    // FastAPI devuelve una lista en "detail" cuando los datos no son válidos.
    if (respuesta.status === 422) throw new Error('Por favor verifique los datos ingresados');
    const error = new Error(
      typeof datos?.detail === 'string' ? datos.detail : 'El servidor no está disponible',
    );
    error.estado = respuesta.status;
    throw error;
  }
  return datos;
}

export const api = {
  usuarioActual: () => pedir('/auth/yo'),
  login: (credenciales) => pedir('/auth/login', 'POST', credenciales),
  registrar: (datos) => pedir('/auth/registro', 'POST', datos),
  logout: () => pedir('/auth/logout', 'POST'),
  recuperarContrasena: (datos) => pedir('/auth/recuperar', 'POST', datos),
  restablecerContrasena: (datos) => pedir('/auth/restablecer', 'POST', datos),

  editarCuenta: (datos) => pedir('/cuenta', 'PUT', datos),
  guardarTelefono: (telefono) => pedir('/cuenta/telefono', 'PUT', { telefono }),
  cambiarContrasena: (datos) => pedir('/cuenta/contrasena', 'PUT', datos),

  menu: (pagina) => pedir(`/menu/${pagina}`),
  productos: () => pedir('/productos'),
  crearProducto: (producto) => pedir('/productos', 'POST', producto),
  editarProducto: (id, producto) => pedir(`/productos/${id}`, 'PUT', producto),
  eliminarProducto: (id) => pedir(`/productos/${id}`, 'DELETE'),

  personal: () => pedir('/dueno/personal'),
  registrarPersonal: (datos) => pedir('/dueno/personal', 'POST', datos),
  quitarPersonal: (id) => pedir(`/dueno/personal/${id}`, 'DELETE'),
  ventas: () => pedir('/dueno/ventas'),

  pedidosDeTodos: () => pedir('/pedidos/todos'),
  cambiarEstadoPedido: (id, anterior, estado) =>
    pedir(`/pedidos/${id}/estado`, 'PUT', { anterior, estado }),
  misPedidos: () => pedir('/pedidos'),
  crearPedido: (lineas) => pedir('/pedidos', 'POST', { lineas }),
  pedido: (id) => pedir(`/pedidos/${id}`),
  pagarPedido: (id, pago) => pedir(`/pedidos/${id}/pago`, 'POST', pago),
  cancelarPedido: (id) => pedir(`/pedidos/${id}/cancelar`, 'POST'),
  resenas: () => pedir('/resenas'),
  crearResena: (resena) => pedir('/resenas', 'POST', resena),
  eliminarResena: (id) => pedir(`/resenas/${id}`, 'DELETE'),
};
