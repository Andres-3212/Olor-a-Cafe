const COMIDA_CASERA = {
  titulo: (
    <>
      Disfruta tu <span>comidas caseras </span>
      <br />
      antes de clase
    </>
  ),
  texto: (
    <>
      El sabor de lo hecho en casa no tiene comparación <br /> es amor en cada bocado
    </>
  ),
  producto: {
    nombre: 'Salchipapa',
    puntuacion: '4.8',
    precio: '$6.500',
    imagen:
      'https://www.elespectador.com/resizer/B9sJD3EvMDeWcJ1dPjmj5zhw0G0=/arc-anglerfish-arc2-prod-elespectador/public/5XBUUCQAVBBSFA5PLXYCUA7UNA.jpg',
  },
};

/**
 * Contenido fijo de cada página del menú; los productos vienen de la API.
 * La clave es a la vez la ruta (/menu/<clave>) y la página en el backend.
 */
export const PAGINAS_MENU = {
  'bebidas-frias-1': {
    encabezado: 'Menu bebidas frias',
    ultimoEnlace: { texto: 'comida artesanal', a: '/menu/comida-de-la-casa' },
    paginacion: { actual: 'bebidas-frias-1' },
    portada: {
      titulo: (
        <>
          Disfruta tu <span>limonada de coco</span>
        </>
      ),
      texto: (
        <>
          Aumente tu productividad y mejore su estado <br /> de ánimo con una deliciosa limonada
        </>
      ),
      producto: {
        nombre: 'Limonada de coco',
        puntuacion: '4.8',
        precio: '$4,500',
        imagen:
          'https://th.bing.com/th/id/OIP.Co1PRllCoQgBLcBbZSvAJgHaHa?rs=1&pid=ImgDetMain',
      },
    },
  },
  'bebidas-frias-2': {
    encabezado: 'Menu bebidas frias',
    paginacion: { actual: 'bebidas-frias-2' },
    portada: {
      titulo: (
        <>
          Disfruta tu <span>Helado</span>
          <br />
          despues de clase
        </>
      ),
      texto: (
        <>
          Aumente su productividad y mejore su estado <br /> de ánimo con un rico helado
        </>
      ),
      producto: {
        nombre: 'Helado',
        puntuacion: '4.8',
        precio: '$3,500',
        imagen: '/imagenes/helado2.png',
      },
    },
  },
  'bebidas-frias-3': {
    encabezado: 'Menu bebidas frias',
    paginacion: { actual: 'bebidas-frias-3' },
    portada: {
      titulo: (
        <>
          Disfruta tu <span>monster</span>
          <br />
          antes de clase
        </>
      ),
      texto: (
        <>
          Aumente su productividad y mejore su estado <br /> de ánimo con una bebida energizante por{' '}
          <br /> la mañana
        </>
      ),
      producto: {
        nombre: 'Monster',
        puntuacion: '5.0',
        precio: '$9,500',
        imagen: '/imagenes/monster.png',
      },
    },
  },
  paquetes: {
    encabezado: 'Menú Paquetes',
    paginacion: { actual: 'paquetes' },
    tamanoIcono: 16,
    portada: {
      titulo: (
        <>
          Disfruta tu <span>alfajor</span>
          <br />
          durante las clases
        </>
      ),
      texto: (
        <>
          Aumente su productividad y mejore su estado <br /> de ánimo con un alfajor
        </>
      ),
      producto: {
        nombre: 'Alfajor',
        puntuacion: '4.5',
        precio: '$4,800',
        imagen: '/imagenes/alfajor.png',
      },
    },
  },
  'comida-de-la-casa': {
    encabezado: 'Menu comida de la casa',
    paginacion: { actual: 'bebidas-frias-1', quinta: 'comida-de-la-casa-2' },
    portada: COMIDA_CASERA,
  },
  'comida-de-la-casa-2': {
    encabezado: 'Menu comida de la casa',
    paginacion: { actual: 'bebidas-frias-1', quinta: 'bebidas-calientes' },
    // En esta página la paginación ocupa una celda de la cuadrícula de productos.
    paginacionEnCuadricula: true,
    portada: COMIDA_CASERA,
  },
  'bebidas-calientes': {
    encabezado: 'Menu comida de la casa',
    paginacion: { actual: 'bebidas-frias-1', quinta: 'comida-de-la-casa' },
    portada: {
      titulo: (
        <>
          Disfruta tus <span>bebidas calientes </span>
          <br />
          antes de clase
        </>
      ),
      texto: (
        <>
          Nada como el calor de una bebida reconfortante <br /> para comenzar o terminar el día
        </>
      ),
      producto: {
        nombre: 'Te En Leche',
        puntuacion: '4.8',
        precio: '$3.800',
        imagen:
          'https://tetique.com/cdn/shop/articles/puedes-agregar-leche-al-te-negro-pexels_1200x630.jpg?v=1654426349',
      },
    },
  },
};
