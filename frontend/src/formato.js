// 6500 -> "$6.500"
export const formatearPrecio = (precio) =>
  `$${String(precio).replace(/\B(?=(\d{3})+$)/g, '.')}`;

// Siempre la hora de la cafetería, esté donde esté quien mira.
const FECHA = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Bogota',
});
export const formatearFecha = (texto) => FECHA.format(new Date(texto));

// Estado de un pedido, con su color de Bootstrap.
export const ESTADOS_PEDIDO = {
  pagado: { texto: 'En preparación', color: 'primary' },
  listo: { texto: 'Listo para recoger', color: 'success' },
  entregado: { texto: 'Entregado', color: 'secondary' },
  pendiente: { texto: 'Pendiente de pago', color: 'warning' },
  cancelado: { texto: 'Cancelado', color: 'danger' },
};

// Atributos del campo del teléfono. Las reglas son las del backend (schemas.py).
export const CAMPO_TELEFONO = {
  type: 'tel',
  name: 'telefono',
  placeholder: '310 123 4567',
  autoComplete: 'tel',
  maxLength: 25,
  pattern: String.raw`[\s\(\).\-]*(\+?([\s\(\).\-]*[0-9]){7,15}[\s\(\).\-]*)?`,
  title: 'Entre 7 y 15 números',
};

export const textoExistencias = (cantidad) =>
  cantidad === 0 ? 'Agotado' : `Disponibles: ${cantidad}`;

// Estado de las existencias, con su color de Bootstrap.
export function estadoDe(cantidad) {
  if (cantidad === 0) return { color: 'danger', texto: 'Agotado' };
  if (cantidad <= 5) return { color: 'warning', texto: 'Pocas Unidades' };
  return { color: 'success', texto: 'Disponible' };
}

// "Avena Cubana" + "12oz" -> "Avena Cubana 12oz"
export const nombreCompleto = ({ nombre, presentacion }) => `${nombre} ${presentacion}`.trim();
