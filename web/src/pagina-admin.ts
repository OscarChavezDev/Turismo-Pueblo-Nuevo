// Acceso municipal (/admin): confirmar el estado cada 3 días y publicar o retirar avisos.
// Los permisos los revisa el servidor; esta pantalla solo ofrece las acciones.
import type { Pagina } from './main';
import type { Guia } from './lugares';
import { avisoHtml, escapar, estadoDe, etiquetaEstado, guardarEstado, haceCuanto, NIVELES, type Estado } from './estado';

interface Sesion { nombre: string; rol: 'administrador' | 'editor' }
class ErrorApi extends Error {
  codigo: number;
  constructor(mensaje: string, codigo: number) { super(mensaje); this.codigo = codigo; }
}

const DIA = 24 * 3600_000;

async function api<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  let respuesta: Response;
  try {
    respuesta = await fetch(`/api${ruta}`, {
      method: metodo,
      cache: 'no-store',
      credentials: 'same-origin',
      // La cabecera x-guia le dice al servidor que el pedido sale de esta página y no de otro sitio.
      headers: { 'x-guia': '1', ...(cuerpo === undefined ? {} : { 'content-type': 'application/json' }) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(70_000),
    });
  } catch {
    throw new ErrorApi('No hay conexión con el servidor. El acceso municipal necesita internet.', 0);
  }
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new ErrorApi(datos.error ?? 'El servidor no pudo atender el pedido.', respuesta.status);
  return datos as T;
}

export function paginaAdmin(sitio: HTMLElement, guia: Guia): Pagina {
  let cerrada = false;
  sitio.innerHTML = `<section class="admin"><p class="admin-espera">Conectando con el servidor… Si estaba en reposo, puede tardar hasta un minuto.</p></section>`;
  const caja = sitio.querySelector<HTMLElement>('.admin')!;

  const fallo = (error: unknown) => {
    if (cerrada) return;
    if (error instanceof ErrorApi && error.codigo === 401) return entrar('Tu sesión terminó. Vuelve a entrar.');
    caja.innerHTML = `<h1>Acceso municipal</h1><p class="mensaje">${(error as Error).message}</p>
      <button class="boton" type="button">Reintentar</button>`;
    caja.querySelector('button')!.addEventListener('click', inicio);
  };

  function inicio() {
    caja.innerHTML = '<p class="admin-espera">Conectando con el servidor…</p>';
    api<Sesion>('GET', '/sesion').then(panel).catch((error) => {
      if (error instanceof ErrorApi && error.codigo === 401) entrar();
      else fallo(error);
    });
  }

  function entrar(aviso = '') {
    if (cerrada) return;
    caja.innerHTML = `
      <h1>Acceso municipal</h1>
      <p class="admin-ayuda">Solo para el personal de la Municipalidad Distrital de Pueblo Nuevo. <a href="/manual.html" target="_blank" rel="noopener">Ver el manual</a></p>
      <form class="admin-entrar">
        <label>Usuario <input name="nombre" autocomplete="username" required maxlength="40" /></label>
        <label>Contraseña <input name="clave" type="password" autocomplete="current-password" required maxlength="200" /></label>
        <button class="boton" type="submit">Entrar</button>
        <p class="mensaje" role="alert">${aviso}</p>
      </form>`;
    const form = caja.querySelector('form')!;
    form.addEventListener('submit', async (evento) => {
      evento.preventDefault();
      const boton = form.querySelector('button')!;
      const datos = new FormData(form);
      boton.disabled = true;
      boton.textContent = 'Entrando…';
      try {
        panel(await api<Sesion>('POST', '/sesion', { nombre: datos.get('nombre'), clave: datos.get('clave') }));
      } catch (error) {
        if (cerrada) return;
        form.querySelector('.mensaje')!.textContent = (error as Error).message;
        boton.disabled = false;
        boton.textContent = 'Entrar';
      }
    });
    form.querySelector('input')!.focus();
  }

  async function panel(sesion: Sesion) {
    if (cerrada) return;
    let estado: Estado;
    try {
      estado = await api<Estado>('GET', '/estado');
    } catch (error) {
      return fallo(error);
    }
    guardarEstado(estado);
    dibujar(sesion, estado);
  }

  function dibujar(sesion: Sesion, estado: Estado) {
    if (cerrada) return;
    const plazo = estado.plazoDias * DIA;
    const filas = guia.lugares.map((l) => {
      const e = estadoDe(l.slug)!;
      const restante = e.confirmado ? Date.parse(e.confirmado) + plazo - Date.now() : -1;
      const vence = restante <= 0 ? 'Confirmación vencida' : restante < DIA ? 'Vence en menos de un día' : '';
      return { l, e, vence };
    });
    const pendientes = filas.filter((f) => f.vence).length;
    caja.innerHTML = `
      <div class="admin-cabeza">
        <div>
          <h1>Estado de los lugares</h1>
          <p class="admin-ayuda">Hola, ${escapar(sesion.nombre)} (${sesion.rol}). Confirma cada ${estado.plazoDias} días que todo sigue igual; si algo cambió, publica un aviso.</p>
        </div>
        <div class="admin-acciones">
          <a class="boton claro" href="/qr">Carteles con QR</a>
          <a class="boton claro" href="/manual.html" target="_blank" rel="noopener">Manual</a>
          <button class="boton claro" type="button" data-accion="salir">Salir</button>
        </div>
      </div>
      <div class="admin-todo ${pendientes ? 'pendiente' : ''}">
        <p>${pendientes ? `<strong>${pendientes} ${pendientes === 1 ? 'lugar necesita' : 'lugares necesitan'}</strong> confirmación.` : 'Todo está confirmado.'}</p>
        <button class="boton" type="button" data-accion="todo">Todo sigue igual</button>
      </div>
      <p class="mensaje" role="status"></p>
      <ul class="admin-lugares">${filas.map(({ l, e, vence }) => `
        <li class="admin-lugar ${vence ? 'pendiente' : ''}">
          <div class="admin-lugar-cabeza">
            <div>
              <h2><a href="/lugar/${l.slug}">${l.nombre}</a></h2>
              <p>${etiquetaEstado(e)} ${e.confirmado ? `Confirmado ${haceCuanto(e.confirmado)}` : 'Nunca confirmado'}${vence ? ` · <strong>${vence}</strong>` : ''}</p>
            </div>
            <div class="admin-acciones">
              <button class="boton claro" type="button" data-confirmar="${l.slug}">Confirmar</button>
              <button class="boton claro" type="button" data-nuevo="${l.slug}">Publicar aviso</button>
            </div>
          </div>
          ${e.avisos.map((a) => `
            <div class="admin-aviso">${avisoHtml(a)}<button class="boton claro" type="button" data-retirar="${a.id}">Retirar</button></div>`).join('')}
          <form class="admin-form" data-lugar="${l.slug}" hidden>
            <label>Tipo de aviso
              <select name="nivel">${Object.entries(NIVELES).map(([v, t]) => `<option value="${v}" ${v === 'precaucion' ? 'selected' : ''}>${t}</option>`).join('')}</select>
            </label>
            <label>Texto que verá el turista
              <textarea name="texto" required minlength="5" maxlength="280" rows="3" placeholder="Ej.: Camino con barro por las lluvias, lleva botas."></textarea>
            </label>
            <label>El mismo texto en inglés (opcional; si lo dejas vacío, se muestra en español)
              <textarea name="textoEn" maxlength="280" rows="2" lang="en" placeholder="E.g.: Muddy trail after the rain, wear boots."></textarea>
            </label>
            <label>Hasta (opcional; si lo dejas vacío, sigue hasta que lo retires)
              <input name="fin" type="date" min="${new Date(Date.now() + DIA).toLocaleDateString('en-CA', { timeZone: 'America/Lima' })}" />
            </label>
            <div class="admin-acciones">
              <button class="boton" type="submit">Publicar</button>
              <button class="boton claro" type="button" data-cancelar>Cancelar</button>
            </div>
          </form>
        </li>`).join('')}
      </ul>`;

    const mensaje = caja.querySelector<HTMLElement>('.mensaje')!;
    /** Ejecuta una acción, deja los botones quietos mientras tanto y redibuja con el estado nuevo. */
    const hacer = async (boton: HTMLButtonElement, accion: () => Promise<Estado>, listo: string) => {
      caja.querySelectorAll('button').forEach((b) => (b.disabled = true));
      boton.textContent = 'Guardando…';
      try {
        const nuevo = await accion();
        guardarEstado(nuevo);
        dibujar(sesion, nuevo);
        caja.querySelector('.mensaje')!.textContent = listo;
      } catch (error) {
        if (error instanceof ErrorApi && error.codigo === 401) return entrar('Tu sesión terminó. Vuelve a entrar.');
        dibujar(sesion, estado);
        caja.querySelector('.mensaje')!.textContent = (error as Error).message;
      }
    };

    caja.querySelector<HTMLButtonElement>('[data-accion="todo"]')!.addEventListener('click', (e) =>
      hacer(e.currentTarget as HTMLButtonElement, () => api('POST', '/confirmaciones', {}), 'Listo: los cinco lugares quedan confirmados.'));
    caja.querySelector('[data-accion="salir"]')!.addEventListener('click', async () => {
      await api('DELETE', '/sesion').catch(() => {});
      entrar('Saliste de tu cuenta.');
    });
    caja.querySelectorAll<HTMLButtonElement>('[data-confirmar]').forEach((b) => b.addEventListener('click', () =>
      hacer(b, () => api('POST', '/confirmaciones', { lugares: [b.dataset.confirmar] }), 'Lugar confirmado.')));
    caja.querySelectorAll<HTMLButtonElement>('[data-retirar]').forEach((b) => b.addEventListener('click', () => {
      if (confirm('¿Retirar este aviso? Dejará de verse en la guía.')) {
        hacer(b, () => api('DELETE', `/avisos/${b.dataset.retirar}`), 'Aviso retirado.');
      }
    }));
    caja.querySelectorAll<HTMLButtonElement>('[data-nuevo]').forEach((b) => b.addEventListener('click', () => {
      const form = caja.querySelector<HTMLFormElement>(`.admin-form[data-lugar="${b.dataset.nuevo}"]`)!;
      form.hidden = false;
      form.querySelector('textarea')!.focus();
    }));
    caja.querySelectorAll<HTMLFormElement>('.admin-form').forEach((form) => {
      form.querySelector('[data-cancelar]')!.addEventListener('click', () => { form.hidden = true; form.reset(); });
      form.addEventListener('submit', (evento) => {
        evento.preventDefault();
        const datos = new FormData(form);
        const fin = String(datos.get('fin') || '');
        hacer(form.querySelector('[type="submit"]')!, () => api('POST', '/avisos', {
          lugar: form.dataset.lugar,
          nivel: datos.get('nivel'),
          texto: datos.get('texto'),
          textoEn: datos.get('textoEn') || undefined,
          // La fecha elegida vale hasta el final de ese día, hora de Perú.
          fin: fin ? `${fin}T23:59:59-05:00` : undefined,
        }), 'Aviso publicado: ya se ve en la guía.');
      });
    });
    mensaje.textContent = '';
  }

  inicio();
  return { titulo: 'Acceso municipal', cerrar: () => { cerrada = true; } };
}
