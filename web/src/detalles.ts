import { MercatorCoordinate, type CustomLayerInterface, type Map as Mapa } from 'maplibre-gl';
import { modeloArbol, modeloBote, modeloCaida, modeloCasa, modeloCueva, modeloDisco, modeloMuelle, modeloPalma, modeloPalmera, modeloRenaco, type Modelo } from './modelos';

// Punto de referencia de las posiciones; el mismo que en herramientas/preparar_detalles.py.
const ORIGEN = MercatorCoordinate.fromLngLat([-76.0, -9.12]);
const UNIDAD = ORIGEN.meterInMercatorCoordinateUnits();

/** Datos por copia: este, norte, altura del suelo, ancho, fondo, alto, giro, variante de color. */
const CAMPOS = 8;

const VERTICES = `#version 300 es
in vec3 a_pos; in vec3 a_normal; in vec4 a_color;
in vec3 i_lugar; in vec3 i_talla; in vec2 i_giro;
uniform mat4 u_matriz; uniform float u_relieve; uniform float u_aumento;
uniform vec3 u_paleta[8]; uniform vec3 u_sol; uniform vec3 u_sombra; uniform vec3 u_rumbo; uniform bool u_piso;
out vec3 v_color; out float v_borde;
void main() {
  if (u_piso) {
    // Sombra en el suelo: un óvalo corrido hacia el lado opuesto al sol, pegado a la pendiente (i_giro).
    vec2 d = normalize(-u_rumbo.xy);
    vec2 q = a_pos.xy * i_talla.x * u_aumento;
    q += d * (dot(q, d) * 0.5 + i_talla.x * u_aumento * 0.45);
    v_color = u_sombra * 0.16; v_borde = 1.0 - length(a_pos.xy);
    gl_Position = u_matriz * vec4(i_lugar.xy + q, (i_lugar.z + dot(q, i_giro)) * u_relieve + 0.7, 1.0);
    return;
  }
  float c = cos(i_giro.x), s = sin(i_giro.x);
  vec3 p = a_pos * i_talla * u_aumento;
  p = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
  vec3 n = normalize(a_normal / i_talla);
  n = vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
  vec3 base = a_color.a < 0.5 ? u_paleta[int(i_giro.y * 7.99)] : a_color.rgb;
  // Sol cálido, sombra fría y la parte baja más oscura: así se nota el volumen.
  float sol = smoothstep(-0.25, 0.95, dot(n, normalize(u_rumbo)));
  float alto = smoothstep(-0.1, 0.9, a_pos.z);
  v_color = base * mix(u_sombra, u_sol, sol) * (0.8 + 0.28 * alto);
  v_borde = -1.0;
  gl_Position = u_matriz * vec4(i_lugar.xy + p.xy, i_lugar.z * u_relieve + p.z, 1.0);
}`;
const FRAGMENTOS = `#version 300 es
precision mediump float;
in vec3 v_color; in float v_borde; uniform float u_opacidad; out vec4 color;
void main() {
  float a = v_borde < 0.0 ? 1.0 : 0.38 * smoothstep(0.0, 0.6, v_borde);
  color = vec4(min(v_color, 1.0), 1.0) * u_opacidad * a;
}`;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const TECHOS = ['#d6533a', '#e8794b', '#c24633', '#f09a5a', '#7fa3bd', '#b4c5cc', '#dd6f42', '#4f9a92'].flatMap(rgb);
const FOLLAJE = ['#3f9a4c', '#57b356', '#2d8450', '#7cc455', '#2f8f63', '#9ccb58', '#4aa551', '#6bb24a'].flatMap(rgb);
const BOTES = ['#58b947', '#58b947', '#e5533d', '#2f8fd0', '#58b947', '#f0b63a', '#58b947', '#2f8fd0'].flatMap(rgb);

/** Copias de un modelo en un cuadro del terreno; solo se dibujan los cuadros que están a la vista. */
interface Zona { x: number; y: number; z: number; inicio: number; cantidad: number }
/** Colores y dirección de la luz; las ilustraciones usan otras horas del día. */
export const LUZ = {
  sol: [1.1, 1.05, 0.9],
  sombra: [0.5, 0.64, 0.76],
  rumbo: [-0.62, -0.28, 0.72],
};

interface Grupo { piso?: boolean; modelo: Modelo; copias: Float32Array; zonas: Zona[]; paleta: number[]; desde: number; ralear: boolean }
const LADO = 900; // metros por cuadro

function porZonas(filas: number[][]) {
  const cuadros = new Map<string, number[][]>();
  for (const f of filas) {
    const clave = `${Math.floor(f[0] / LADO)},${Math.floor(f[1] / LADO)}`;
    if (!cuadros.has(clave)) cuadros.set(clave, []);
    cuadros.get(clave)!.push(f);
  }
  let inicio = 0;
  const zonas = [...cuadros].map(([clave, suyas]): Zona => {
    const [x, y] = clave.split(',').map((v) => (Number(v) + 0.5) * LADO);
    suyas.sort((a, b) => (Math.abs(a[0] * 997) % 1) - (Math.abs(b[0] * 997) % 1)); // al azar, para poder ralear de lejos
    const zona = { x, y, z: suyas[0][2], inicio, cantidad: suyas.length };
    inicio += suyas.length;
    return zona;
  });
  return { copias: new Float32Array([...cuadros.values()].flat(2)), zonas };
}

async function leerFilas(nombre: string, columnas: number): Promise<number[][]> {
  const respuesta = await fetch(`/datos/${nombre}.bin`);
  if (!respuesta.ok) throw new Error(`No se pudo leer ${nombre} (${respuesta.status})`);
  const datos = new Float32Array(await respuesta.arrayBuffer());
  return Array.from({ length: datos.length / columnas }, (_, i) => [...datos.subarray(i * columnas, (i + 1) * columnas)]);
}

async function prepararGrupos(): Promise<Grupo[]> {
  const [casas, arboles, adornos] = await Promise.all([
    leerFilas('casas', 9),
    leerFilas('arboles', 8),
    fetch('/datos/adornos.json').then((r) => r.json() as Promise<Record<string, number[][]>>),
  ]);
  const grupo = (modelo: Modelo, filas: number[][], paleta: number[], desde: number, ralear = false): Grupo =>
    ({ modelo, ...porZonas(filas), paleta, desde, ralear });
  const casa = (f: number[]) => [f[0], f[1], f[2], f[3], f[4], f[5], f[6], f[8]];
  const arbol = (f: number[]) => [f[0], f[1], f[2], f[3] * 1.35, f[3] * 1.35, f[3] * 1.2, f[5] * 6.28, f[5]];
  const sombra = (f: number[]) => [f[0], f[1], f[2], f[3] * (f[4] === 2 ? 0.75 : 0.5), 1, 1, f[6], f[7]];
  return [
    { ...grupo(modeloDisco(), arboles.map(sombra), FOLLAJE, 13, true), piso: true },
    grupo(modeloCasa(), casas.filter((f) => !f[7]).map(casa), TECHOS, 12.5),
    grupo(modeloPalma(), casas.filter((f) => f[7]).map(casa), TECHOS, 12.5),
    grupo(modeloArbol(), arboles.filter((f) => f[4] === 0).map(arbol), FOLLAJE, 12.8, true),
    grupo(modeloPalmera(), arboles.filter((f) => f[4] === 1).map(arbol), FOLLAJE, 13.2, true),
    grupo(modeloRenaco(), arboles.filter((f) => f[4] === 2).map(arbol), FOLLAJE, 12.5),
    grupo(modeloBote(), adornos.botes, BOTES, 13),
    grupo(modeloMuelle(), adornos.muelle, TECHOS, 13),
    grupo(modeloCaida(), adornos.catarata, TECHOS, 12),
    grupo(modeloCueva(), adornos.cueva, TECHOS, 12),
  ].filter((g) => g.copias.length);
}

function compilar(gl: WebGL2RenderingContext) {
  const programa = gl.createProgram()!;
  for (const [tipo, codigo] of [[gl.VERTEX_SHADER, VERTICES], [gl.FRAGMENT_SHADER, FRAGMENTOS]] as const) {
    const parte = gl.createShader(tipo)!;
    gl.shaderSource(parte, codigo);
    gl.compileShader(parte);
    if (!gl.getShaderParameter(parte, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(parte) ?? 'shader');
    gl.attachShader(programa, parte);
  }
  gl.linkProgram(programa);
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(programa) ?? 'programa');
  return programa;
}

/** Casas, árboles y adornos en 3D. Cada modelo se dibuja de una sola vez para todas sus copias. */
export async function agregarDetalles(mapa: Mapa, antesDe?: string) {
  const grupos = await prepararGrupos();
  let programa: WebGLProgram;
  let piezas: { vao: WebGLVertexArrayObject; vertices: number; buffer: WebGLBuffer; grupo: Grupo }[] = [];
  const u: Record<string, WebGLUniformLocation | null> = {};
  const sitio: Record<string, number> = {};
  /** WebGL2 no permite empezar a mitad de las copias: se corre el inicio de la lectura. */
  const leerDesde = (gl: WebGL2RenderingContext, copia: number) => {
    const inicio = copia * CAMPOS * 4;
    gl.vertexAttribPointer(sitio.i_lugar, 3, gl.FLOAT, false, CAMPOS * 4, inicio);
    gl.vertexAttribPointer(sitio.i_talla, 3, gl.FLOAT, false, CAMPOS * 4, inicio + 12);
    gl.vertexAttribPointer(sitio.i_giro, 2, gl.FLOAT, false, CAMPOS * 4, inicio + 24);
  };

  const capa: CustomLayerInterface = {
    id: 'detalles',
    type: 'custom',
    renderingMode: '3d',
    onAdd(_mapa, gl) {
      programa = compilar(gl);
      for (const n of ['u_matriz', 'u_relieve', 'u_aumento', 'u_paleta', 'u_opacidad', 'u_sol', 'u_sombra', 'u_rumbo', 'u_piso']) u[n] = gl.getUniformLocation(programa, n);
      for (const n of ['a_pos', 'a_normal', 'a_color', 'i_lugar', 'i_talla', 'i_giro']) sitio[n] = gl.getAttribLocation(programa, n);
      piezas = grupos.map((grupo) => {
        const vao = gl.createVertexArray()!;
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, grupo.modelo, gl.STATIC_DRAW);
        Object.values(sitio).forEach((s) => gl.enableVertexAttribArray(s));
        gl.vertexAttribPointer(sitio.a_pos, 3, gl.FLOAT, false, 40, 0);
        gl.vertexAttribPointer(sitio.a_normal, 3, gl.FLOAT, false, 40, 12);
        gl.vertexAttribPointer(sitio.a_color, 4, gl.FLOAT, false, 40, 24);
        const buffer = gl.createBuffer()!;
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, grupo.copias, gl.STATIC_DRAW);
        for (const n of ['i_lugar', 'i_talla', 'i_giro']) gl.vertexAttribDivisor(sitio[n], 1);
        return { vao, vertices: grupo.modelo.length / 10, buffer, grupo };
      });
      gl.bindVertexArray(null);
    },
    render(gl, opciones) {
      const zoom = mapa.getZoom();
      if (zoom < 12) return;
      // De metros locales a la matriz del mapa, calculado con doble precisión.
      const m = opciones.defaultProjectionData.mainMatrix as ArrayLike<number>;
      const matriz = new Float32Array(16);
      for (let f = 0; f < 4; f++) {
        matriz[f] = m[f] * UNIDAD;
        matriz[4 + f] = -m[4 + f] * UNIDAD;
        matriz[8 + f] = m[8 + f] * UNIDAD;
        matriz[12 + f] = m[f] * ORIGEN.x + m[4 + f] * ORIGEN.y + m[12 + f];
      }
      gl.useProgram(programa);
      gl.uniformMatrix4fv(u.u_matriz, false, matriz);
      const relieve = mapa.getTerrain()?.exaggeration ?? 0;
      gl.uniform1f(u.u_relieve, relieve);

      gl.uniform3fv(u.u_sol, LUZ.sol);
      gl.uniform3fv(u.u_sombra, LUZ.sombra);
      gl.uniform3fv(u.u_rumbo, LUZ.rumbo);

      // Planos de los cuatro costados y del frente de lo que se ve, en metros.
      const fila = (f: number) => [0, 4, 8, 12].map((c) => matriz[c + f]);
      const w = fila(3);
      const planos = [...[0, 1].flatMap((f) => [1, -1].map((s) => fila(f).map((v, i) => w[i] + s * v))), w].map((p) => {
        const largo = Math.hypot(p[0], p[1], p[2]);
        return p.map((v) => v / largo);
      });
      const centro = MercatorCoordinate.fromLngLat(mapa.getCenter());
      const cx = (centro.x - ORIGEN.x) / UNIDAD, cy = (ORIGEN.y - centro.y) / UNIDAD;
      const cerca = 3000 * 2 ** (14.5 - zoom); // hasta aquí, el bosque completo
      // De lejos se agrandan un poco, como en un mapa ilustrado; de cerca van a tamaño real.
      gl.uniform1f(u.u_aumento, 1 + Math.max(0, Math.min(1, (16 - zoom) / 3)) * 0.9);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.STENCIL_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      for (const { vao, vertices, buffer, grupo } of piezas) {
        const opacidad = Math.min(1, (zoom - grupo.desde) * 2);
        if (opacidad <= 0) continue;
        gl.uniform1i(u.u_piso, grupo.piso ? 1 : 0);
        gl.depthMask(!grupo.piso);
        gl.uniform1f(u.u_opacidad, opacidad);
        gl.uniform3fv(u.u_paleta, grupo.paleta);
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        for (const { x, y, z, inicio, cantidad } of grupo.zonas) {
          if (planos.some((p) => p[0] * x + p[1] * y + p[2] * z * relieve + p[3] < -LADO)) continue;
          const lejos = Math.max(1, Math.hypot(x - cx, y - cy) / cerca);
          if (grupo.piso && lejos > 1.6) continue; // de lejos las sombras de los árboles no se notan
          leerDesde(gl, inicio);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, vertices, grupo.ralear ? Math.ceil(cantidad / lejos) : cantidad);
        }
      }
      gl.bindVertexArray(null);
    },
  };
  mapa.addLayer(capa, antesDe);
}
