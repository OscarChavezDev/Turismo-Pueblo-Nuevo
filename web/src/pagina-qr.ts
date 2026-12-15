// Carteles con QR para imprimir (requisito RF-11): uno por lugar, en hojas A5.
// El QR lleva a la ficha del lugar en la dirección donde esté publicada la guía.
import qrcode from 'qrcode-generator';
import type { Pagina } from './main';
import { costo, iconoSvg, tiempo, TIPOS, type Guia } from './lugares';

/** QR en SVG, con corrección de errores media: se sigue leyendo con algo de suciedad o brillo. */
function qrSvg(texto: string) {
  const qr = qrcode(0, 'M');
  qr.addData(texto);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}

export function paginaQr(sitio: HTMLElement, guia: Guia): Pagina {
  sitio.innerHTML = `
    <section class="qr-ayuda">
      <h1>Carteles con QR</h1>
      <p>Un cartel por lugar, en hoja A5. Al escanearlo se abre la ficha del lugar con su ruta, precio y avisos del día.</p>
      <p>Los QR apuntan a <strong>${location.origin}</strong>. Si la guía se publica en otra dirección, vuelve a imprimirlos desde ahí.</p>
      <button class="boton" type="button">Imprimir carteles</button>
    </section>
    <div class="carteles">${guia.lugares.map((l) => {
      const enlace = `${location.origin}/lugar/${l.slug}?desde=qr`;
      return `
      <article class="cartel" style="--color:${TIPOS[l.tipo].color}">
        <p class="cartel-marca">Pueblo Nuevo · Guía turística</p>
        <p class="cartel-tipo">${iconoSvg(l.tipo)}${TIPOS[l.tipo].nombre}</p>
        <h2>${l.nombre}</h2>
        <p class="cartel-lema">${l.lema}</p>
        <div class="cartel-qr" role="img" aria-label="Código QR que abre ${enlace}">${qrSvg(enlace)}</div>
        <p class="cartel-llamado">Escanea para ver cómo llegar,<br />el precio y los avisos del día</p>
        <p class="cartel-ingles" lang="en">Scan for directions, prices and today's notices · in English too</p>
        <p class="cartel-datos">${l.costo ? `${costo(l)} por persona` : 'Ingreso libre'} · ${tiempo(l.minutos)} desde Tingo María</p>
        <p class="cartel-pie">Municipalidad Distrital de Pueblo Nuevo</p>
      </article>`;
    }).join('')}
    </div>`;
  sitio.querySelector('.qr-ayuda button')!.addEventListener('click', () => print());
  return { titulo: 'Carteles con QR' };
}
