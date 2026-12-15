// Hoja de ruta: indicaciones con kilómetros, escritas a partir de la red de carreteras
// (clase y nombre de cada vía, según OpenStreetMap) y de los caseríos que se cruzan.
// Sirve para la ruta desde la Plaza de Armas y para la que sale de la ubicación del turista.
import { regional, t } from './idioma';
import { distancia } from './lugares';
import { cargarRed, metros, type Pieza, type Punto, type Red } from './ubicacion';

export type Giro = 'salida' | 'recto' | 'leve-izquierda' | 'leve-derecha' | 'izquierda' | 'derecha' | 'vuelta' | 'pasa' | 'llega' | 'pie' | 'fin';
export interface Indicacion {
  /** Metros desde el inicio de la ruta. */
  en: number;
  giro: Giro;
  texto: string;
  punto: Punto;
}

/** Lo que hace falta saber del final: el lugar y el tramo a pie. */
export interface Llegada { lugar: string; pie: Punto[]; metrosPie: number; sube: number; aproximado: boolean }

const rumbo = (a: Punto, b: Punto) => (Math.atan2((b[0] - a[0]) * 109900, (b[1] - a[1]) * 110600) * 180) / Math.PI;
const giroEntre = (desde: number, hacia: number) => ((hacia - desde + 540) % 360) - 180;

/** Punto a «m» metros a lo largo de una línea (o el último si es más corta). */
function avanzar(linea: Punto[], m: number): Punto {
  for (let i = 1; i < linea.length; i++) {
    const d = metros(linea[i - 1], linea[i]);
    if (d >= m) {
      const f = m / (d || 1);
      return [linea[i - 1][0] + (linea[i][0] - linea[i - 1][0]) * f, linea[i - 1][1] + (linea[i][1] - linea[i - 1][1]) * f];
    }
    m -= d;
  }
  return linea.at(-1)!;
}
/** Rumbo con que sale una línea (sus primeros 30 m) y con que llega (sus últimos 30 m). */
const rumboSalida = (linea: Punto[]) => rumbo(linea[0], avanzar(linea, 30));
const rumboLlegada = (linea: Punto[]) => rumbo(avanzar([...linea].reverse(), 30), linea.at(-1)!);

const PUNTOS = (): [number, string, string][] => [
  [0, 'norte', 'north'], [45, 'noreste', 'northeast'], [90, 'este', 'east'], [135, 'sureste', 'southeast'],
  [180, 'sur', 'south'], [225, 'suroeste', 'southwest'], [270, 'oeste', 'west'], [315, 'noroeste', 'northwest'],
];
const haciaEl = (grados: number) => {
  const [, es, en] = PUNTOS()[Math.round(((grados + 360) % 360) / 45) % 8];
  return t(`hacia el ${es}`, `heading ${en}`);
};

/** Cómo llamar a una vía: por su nombre, o por su clase si no lo tiene. */
export function via(p: Pieza) {
  if (p.nombre) return p.nombre;
  return {
    troncal: t('la carretera', 'the highway'),
    principal: t('la carretera', 'the road'),
    local: t('la vía vecinal', 'the local road'),
    camino: t('el camino', 'the track'),
    calle: t('la calle', 'the street'),
  }[p.clase] ?? t('el camino', 'the road');
}
/** Código de la vía, como PE-18A, si el nombre lo trae. */
const codigo = (p: Pieza) => p.nombre.match(/\(([A-Z]{2}-\d+[A-Z]?)\)$/)?.[1] ?? (/^[A-Z]{2}-\d+[A-Z]?$/.test(p.nombre) ? p.nombre : '');
/**
 * ¿Es la misma vía? Lo es con el mismo código (la PE-18A se llama Avenida Raymondi en la ciudad y
 * Carretera Interoceánica afuera), con el mismo nombre, o si una de las dos no tiene nombre y son de la misma clase.
 */
/** Importancia de cada clase de vía. */
const RANGO: Record<string, number> = { troncal: 4, principal: 3, local: 2, calle: 1, camino: 0 };
const misma = (a: Pieza, b: Pieza) => {
  if (codigo(a) && codigo(a) === codigo(b)) return true;
  if (a.nombre && b.nombre) return a.nombre === b.nombre;
  return a.clase === b.clase;
};

/**
 * La vía a la que realmente se entra: si lo primero es un enlace corto, la más larga de los 400 m siguientes.
 * (En el empalme de la PE-18A con la PE-5N, por ejemplo, hay 100 m de enlace antes de la carretera.)
 */
function adelante(piezas: Pieza[], desde: number) {
  let mejor = piezas[desde];
  let recorrido = 0;
  for (let i = desde; i < piezas.length && recorrido < 400; i++) {
    if (piezas[i].metros > mejor.metros) mejor = piezas[i];
    recorrido += piezas[i].metros;
  }
  return piezas[desde].metros >= 300 ? piezas[desde] : mejor;
}

function textoGiro(giro: Giro, hacia: string) {
  const es: Partial<Record<Giro, string>> = {
    recto: `Sigue recto por ${hacia}`,
    'leve-izquierda': `Mantente a la izquierda por ${hacia}`,
    'leve-derecha': `Mantente a la derecha por ${hacia}`,
    izquierda: `Gira a la izquierda por ${hacia}`,
    derecha: `Gira a la derecha por ${hacia}`,
    vuelta: `Da la vuelta y toma ${hacia}`,
  };
  const en: Partial<Record<Giro, string>> = {
    recto: `Continue straight on ${hacia}`,
    'leve-izquierda': `Keep left onto ${hacia}`,
    'leve-derecha': `Keep right onto ${hacia}`,
    izquierda: `Turn left onto ${hacia}`,
    derecha: `Turn right onto ${hacia}`,
    vuelta: `Turn around onto ${hacia}`,
  };
  return t(es[giro]!, en[giro]!);
}

interface Poblado { nombre: string; punto: Punto }
let poblados: Promise<Poblado[]> | undefined;
function cargarPoblados() {
  poblados ??= fetch('/datos/poblados.geojson').then((r) => r.json()).then((g: { features: { properties: { nombre: string; clase: string }; geometry: { coordinates: Punto } }[] }) =>
    g.features.filter((f) => ['city', 'town', 'village', 'hamlet'].includes(f.properties.clase))
      .map((f) => ({ nombre: f.properties.nombre, punto: f.geometry.coordinates })));
  poblados.catch(() => { poblados = undefined; });
  return poblados;
}

/** Decide si en el cruce entre dos piezas hay que decir algo, y qué giro es. */
function decidir(red: Red, antes: Pieza, despues: Pieza): Giro | null {
  if (antes.nodo < 0 || antes.metros < 1 || despues.metros < 1) return null;
  const llega = rumboLlegada(antes.linea);
  const elegido = giroEntre(llega, rumboSalida(despues.linea));
  // Las otras salidas del cruce, sin contar por dónde se llegó ni la elegida.
  const otras = red.vecinos[antes.nodo]
    .filter(({ tramo }) => tramo !== antes.tramo && tramo !== despues.tramo)
    .map(({ tramo }) => {
      const t = red.tramos[tramo];
      return { angulo: giroEntre(llega, rumboSalida(t.a === antes.nodo ? t.linea : [...t.linea].reverse())), rango: RANGO[t.clase] ?? 0 };
    });
  if (!otras.length) return null; // no hay dónde equivocarse
  const recta = Math.abs(elegido);
  if (recta < 35) {
    // Bifurcación: otra salida casi en la misma dirección y de igual o mayor importancia.
    // Un camino que sale de la carretera en ángulo suave no confunde a nadie.
    const parecidas = otras.filter((o) => Math.abs(o.angulo - elegido) < 50 && Math.abs(o.angulo) < 70 && o.rango >= (RANGO[despues.clase] ?? 0));
    if (parecidas.length) {
      const parecida = parecidas.reduce((a, b) => (Math.abs(b.angulo - elegido) < Math.abs(a.angulo - elegido) ? b : a));
      return elegido > parecida.angulo ? 'leve-derecha' : 'leve-izquierda';
    }
    return misma(antes, despues) ? null : 'recto';
  }
  const lado = elegido > 0 ? 'derecha' : 'izquierda';
  if (recta < 50) return `leve-${lado}`;
  if (recta < 150) return lado;
  return 'vuelta';
}

/**
 * Indicaciones de la ruta, de la salida a la llegada, con los metros en que ocurre cada una.
 * «desde» es el texto de la salida (la Plaza de Armas o la ubicación del turista).
 */
export async function hojaDeRuta(piezas: Pieza[], llegada: Llegada, { desdePlaza = false, caminarAntes = 0, juntarFinal = true } = {}): Promise<Indicacion[]> {
  const [red, pueblos] = await Promise.all([cargarRed(), cargarPoblados().catch(() => [] as Poblado[])]);
  const cercano = (p: Punto, radio: number) => {
    let mejor: Poblado | undefined;
    let d = radio;
    for (const q of pueblos) { const x = metros(p, q.punto); if (x < d) { d = x; mejor = q; } }
    return mejor;
  };
  const lista: Indicacion[] = [];
  const reales = piezas.filter((p) => p.metros >= 1);
  const inicio = reales[0] ?? piezas[0];

  // Salida.
  const salidaRumbo = rumbo(inicio.linea[0], avanzar(piezas.flatMap((p) => p.linea), 200));
  const primera = via(inicio);
  lista.push({
    en: 0, giro: 'salida', punto: inicio.linea[0],
    texto: desdePlaza
      ? t(`Sal de la Plaza de Armas de Tingo María por ${primera}, ${haciaEl(salidaRumbo)}`, `Leave the Plaza de Armas in Tingo María on ${primera}, ${haciaEl(salidaRumbo)}`)
      : caminarAntes > 15
        ? t(`Camina ${distancia(Math.round(caminarAntes / 10) * 10)} hasta ${primera} y ve ${haciaEl(salidaRumbo)}`, `Walk ${distancia(Math.round(caminarAntes / 10) * 10)} to ${primera} and go ${haciaEl(salidaRumbo).replace('heading ', '')}`)
        : t(`Sal por ${primera}, ${haciaEl(salidaRumbo)}`, `Set off on ${primera}, ${haciaEl(salidaRumbo)}`),
  });

  // Giros en los cruces.
  let recorrido = 0;
  const usados = new Set<string>();
  for (let i = 0; i < piezas.length; i++) {
    recorrido += piezas[i].metros;
    const siguiente = piezas.slice(i + 1).find((p) => p.metros >= 1);
    if (!siguiente || piezas[i].metros < 1) continue;
    const giro = decidir(red, piezas[i], siguiente);
    if (!giro) continue;
    // Lo que pasa a pocos metros del final queda dicho en la llegada.
    const final = piezas.reduce((s, p) => s + p.metros, 0);
    if (final - recorrido < 60) continue;
    const punto = siguiente.linea[0];
    const pueblo = cercano(punto, 400);
    if (pueblo) usados.add(pueblo.nombre);
    let texto = textoGiro(giro, via(adelante(piezas, piezas.indexOf(siguiente))));
    if (pueblo) texto = t(`En ${pueblo.nombre}, ${texto[0].toLowerCase()}${texto.slice(1)}`, `In ${pueblo.nombre}, ${texto[0].toLowerCase()}${texto.slice(1)}`);
    const anterior = lista.at(-1)!;
    // Dos giros seguidos se dicen juntos.
    if (anterior.giro !== 'salida' && recorrido - anterior.en < 60) {
      anterior.texto += t(` y enseguida ${texto[0].toLowerCase()}${texto.slice(1)}`, `, then ${texto[0].toLowerCase()}${texto.slice(1)}`);
      continue;
    }
    lista.push({ en: recorrido, giro, texto, punto });
  }

  // Caseríos por los que se pasa, como referencia para saber por dónde se va.
  const total = recorrido;
  const linea = piezas.flatMap((p, i) => (i ? p.linea.slice(1) : p.linea));
  const largos = [0];
  for (let i = 1; i < linea.length; i++) largos.push(largos[i - 1] + metros(linea[i - 1], linea[i]));
  const escala = total / (largos.at(-1) || 1);
  // «Los Peregrinos» y «Peregrino» son el mismo sitio para quien va pasando.
  const raiz = (n: string) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^(los|las|el|la)\s+/, '').replace(/s$/, '');
  const dichos = new Set([...usados].map(raiz));
  for (const pueblo of pueblos) {
    if (usados.has(pueblo.nombre) || dichos.has(raiz(pueblo.nombre))) continue;
    let mejor = { d: 300, en: 0 };
    for (let i = 0; i < linea.length; i += 2) {
      const d = metros(linea[i], pueblo.punto);
      if (d < mejor.d) mejor = { d, en: largos[i] * escala };
    }
    if (mejor.d >= 300 || mejor.en < 400 || total - mejor.en < 400) continue;
    dichos.add(raiz(pueblo.nombre));
    lista.push({ en: mejor.en, giro: 'pasa', punto: pueblo.punto, texto: t(`Pasas por ${pueblo.nombre}`, `You pass through ${pueblo.nombre}`) });
  }
  lista.sort((a, b) => a.en - b.en);

  // Llegada y tramo a pie.
  const fin = linea.at(-1)!;
  if (llegada.metrosPie <= 80) {
    let texto = t(`Llegas a ${llegada.lugar}`, `You arrive at ${llegada.lugar}`);
    // Un giro a pocos pasos del final se dice junto con la llegada.
    const ultimo = lista.at(-1)!;
    const resta = total - ultimo.en;
    if (juntarFinal && !['salida', 'pasa'].includes(ultimo.giro) && resta < 250) {
      lista.pop();
      const m = distancia(Math.max(10, Math.round(resta / 10) * 10));
      texto = t(`${ultimo.texto} y a ${m} llegas a ${llegada.lugar}`, `${ultimo.texto}; ${llegada.lugar} is ${m} ahead`);
    }
    lista.push({ en: total, giro: 'fin', punto: llegada.pie.at(-1) ?? fin, texto });
  } else {
    lista.push({ en: total, giro: 'llega', punto: fin, texto: t('Deja el vehículo: desde aquí se sigue a pie', 'Leave the vehicle: from here you go on foot') });
    const sube = llegada.sube >= 10 ? t(`, subiendo unos ${llegada.sube} m`, `, climbing about ${llegada.sube} m`) : '';
    const aprox = llegada.aproximado ? t('. El sendero exacto se confirma al llegar', '. Ask locally for the exact trail') : '';
    lista.push({
      en: total + llegada.metrosPie, giro: 'pie', punto: llegada.pie.at(-1) ?? fin,
      texto: t(`Camina ${distancia(llegada.metrosPie)} hasta ${llegada.lugar}${sube}${aprox}`, `Walk ${distancia(llegada.metrosPie)} to ${llegada.lugar}${sube}${aprox}`),
    });
  }
  return lista;
}

/** Velocidad típica en colectivo por clase de vía, en km/h; el total se ajusta al tiempo del registro. */
const VELOCIDAD: Record<string, number> = { troncal: 50, principal: 35, local: 25, calle: 20, camino: 15 };
export const minutosModelo = (piezas: Pieza[], metrosPie: number) =>
  piezas.reduce((s, p) => s + (p.metros / 1000 / (VELOCIDAD[p.clase] ?? 20)) * 60, 0) + (metrosPie / 1000 / 3) * 60;

const ICONOS: Record<Giro, string> = {
  salida: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 3v3M12 18v3M3 12h3M18 12h3',
  recto: 'M12 20V4M6 10l6-6 6 6',
  derecha: 'M6 20v-7a4 4 0 0 1 4-4h9M15 5l4 4-4 4',
  izquierda: 'M18 20v-7a4 4 0 0 0-4-4H5M9 5 5 9l4 4',
  'leve-derecha': 'M8 20v-6l8-8M10 6h6v6',
  'leve-izquierda': 'M16 20v-6L8 6M14 6H8v6',
  vuelta: 'M7 20V9a5 5 0 0 1 10 0v6M13 12l4 4 4-4',
  pasa: 'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
  llega: 'M6 21V4h11l-2 4 2 4H6',
  pie: 'M13 3.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M10 21l2.5-6 2.5 2.5V21M8.5 12.5 11 9l3 1.5 2.5 3M11 9l-1 5',
  fin: 'M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11zM12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
};
export const iconoGiro = (giro: Giro) => `<svg class="trazo" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONOS[giro]}"/></svg>`;

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Dónde ocurre: «300 m» al empezar, luego «km 12,4». */
export const marcaKm = (m: number) => (m < 1000 ? `${Math.round(m / 50) * 50} m` : `km ${(m / 1000).toLocaleString(regional(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`);

/** Lista para la ficha: giros con su kilómetro y, más chicos, los caseríos por los que se pasa. */
export const hojaHtml = (lista: Indicacion[]) => lista.map((i) => `
  <li class="${i.giro === 'pasa' ? 'hoja-pasa' : 'hoja-paso'}" data-giro="${i.giro}">
    <span class="hoja-km">${i.giro === 'salida' ? '0 m' : marcaKm(i.en)}</span>
    <span class="hoja-icono">${iconoGiro(i.giro)}</span>
    <span>${escapar(i.texto)}</span>
  </li>`).join('');
