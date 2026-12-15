// Modo claro u oscuro, antes de pintar la página para que no parpadee (ver src/tema.ts).
(function () {
  var tema = null;
  try { tema = localStorage.getItem('guia-tema'); } catch (e) { /* sin almacenamiento */ }
  if (tema !== 'oscuro' && tema !== 'claro') tema = matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
  document.documentElement.dataset.tema = tema;
  var barra = document.querySelector('meta[name="theme-color"]');
  if (barra && tema === 'oscuro') barra.setAttribute('content', '#0c1613');
})();
