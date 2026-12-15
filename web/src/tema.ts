// Modo claro u oscuro. public/tema.js lo fija antes de pintar la página (sin parpadeo);
// aquí se cambia con el botón. Si la elección coincide con la del sistema, se vuelve a seguir al sistema.
const GUARDADO = 'guia-tema';
const sistema = matchMedia('(prefers-color-scheme: dark)');
const raiz = document.documentElement;

export const oscuro = () => raiz.dataset.tema === 'oscuro';

function guardado() {
  try { return localStorage.getItem(GUARDADO); } catch { return null; }
}

export function cambiarTema() {
  const nuevo = oscuro() ? 'claro' : 'oscuro';
  raiz.dataset.tema = nuevo;
  try {
    if ((nuevo === 'oscuro') === sistema.matches) localStorage.removeItem(GUARDADO);
    else localStorage.setItem(GUARDADO, nuevo);
  } catch { /* se usa solo en esta visita */ }
}

// Sin elección guardada, la guía cambia junto con el sistema (por ejemplo, al anochecer).
sistema.addEventListener('change', () => {
  if (!guardado()) raiz.dataset.tema = sistema.matches ? 'oscuro' : 'claro';
});
