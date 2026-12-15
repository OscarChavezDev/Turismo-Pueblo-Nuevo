// Modo claro u oscuro. public/tema.js lo fija antes de pintar la página (sin parpadeo);
// aquí se cambia con el botón. Si la elección coincide con la del sistema, se vuelve a seguir al sistema.
// Al cambiar se lanza el evento «tema», que usa el mapa para pasar a su versión de noche.
const GUARDADO = 'guia-tema';
const sistema = matchMedia('(prefers-color-scheme: dark)');
const raiz = document.documentElement;
const BARRA = { claro: '#083328', oscuro: '#0c1613' };

export const oscuro = () => raiz.dataset.tema === 'oscuro';

function guardado() {
  try { return localStorage.getItem(GUARDADO); } catch { return null; }
}

function poner(tema: 'claro' | 'oscuro') {
  raiz.dataset.tema = tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BARRA[tema]);
  dispatchEvent(new Event('tema'));
}

export function cambiarTema() {
  const nuevo = oscuro() ? 'claro' : 'oscuro';
  poner(nuevo);
  try {
    if ((nuevo === 'oscuro') === sistema.matches) localStorage.removeItem(GUARDADO);
    else localStorage.setItem(GUARDADO, nuevo);
  } catch { /* se usa solo en esta visita */ }
}

// Sin elección guardada, la guía cambia junto con el sistema (por ejemplo, al anochecer).
sistema.addEventListener('change', () => {
  if (!guardado()) poner(sistema.matches ? 'oscuro' : 'claro');
});
