const CORAZON =
  'M20.808,11.079C19.829,16.132,12,20.5,12,20.5s-7.829-4.368-8.808-9.421C2.227,6.1,5.066,3.5,8,3.5a4.444,4.444,0,0,1,4,2,4.444,4.444,0,0,1,4-2C18.934,3.5,21.773,6.1,20.808,11.079Z';

export default function ImagenConCorazon({ producto, esFavorito, alMarcar }) {
  return (
    <div className="product-image-container">
      <img src={producto.imagen} alt={producto.nombre} />
      <label className="ui-like">
        <input
          type="checkbox"
          checked={esFavorito}
          onChange={() => alMarcar(producto)}
          aria-label={`Marcar ${producto.nombre} como favorito`}
        />
        <div className="like">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="">
            <g strokeWidth="0" id="SVGRepo_bgCarrier" />
            <g strokeLinejoin="round" strokeLinecap="round" id="SVGRepo_tracerCarrier" />
            <g id="SVGRepo_iconCarrier">
              <path d={CORAZON} />
            </g>
          </svg>
        </div>
      </label>
    </div>
  );
}
