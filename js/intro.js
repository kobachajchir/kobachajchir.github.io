// Secuencia de la intro: después de la ola de pesos, el punto de "PORTFOLIO." crece
// hasta tapar la pantalla con el color del fondo y deja a la vista la portada.
// "Saltar intro" o Escape la cierran con un fundido. El foco pasa al contenido.
const raiz = document.documentElement;
const intro = document.getElementById('intro');
let iris = intro.querySelector('.iris');
const pagina = document.getElementById('pagina');
const contenido = document.getElementById('contenido');
let timer;

// Escala que necesita el punto para cubrir la esquina más lejana de la ventana
function setCover() {
  const r = iris.getBoundingClientRect();
  if (!r.width) return;
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const far = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy));
  iris.style.setProperty('--cover', ((far * 2) / iris.offsetWidth * 1.05).toFixed(1));
}

function finish() {
  if (!raiz.classList.contains('con-intro')) return;
  clearTimeout(timer);
  intro.classList.add('is-done');
  // Al sacar .con-intro arrancan las entradas de la portada
  raiz.classList.remove('con-intro');
  pagina.inert = false;
  contenido.focus({ preventScroll: true });
}

async function play() {
  // La portada queda detrás, lista para aparecer cuando termine la intro.
  // Sin esto, al recargar el navegador devuelve el scroll a donde estaba.
  history.scrollRestoration = 'manual';
  scrollTo({ top: 0, behavior: 'instant' });
  raiz.classList.add('con-intro');
  intro.classList.remove('is-done');
  pagina.inert = true;
  intro.getAnimations({ subtree: true }).forEach((a) => { a.cancel(); a.play(); });
  await document.fonts.ready;
  setCover();
  const cierre = iris.getAnimations().find((a) => a.animationName === 'iris');
  if (cierre) {
    cierre.finished.then(finish, () => {});
  } else {
    // Movimiento reducido: no hay secuencia; se muestra el título y se pasa a la portada con un fundido
    timer = setTimeout(finish, 1800);
  }
}

// Variante del easter egg: misma animación con otros textos
const textos = {
  normal: { tipeado: 'iniciando… cargando portfolio 2026', esquina: 'Bienvenido', fino: 'PORT', letras: 'FOLIO', nombre: 'Koba Chajchir' },
  dev: { tipeado: 'acceso concedido… modo desarrollador', esquina: 'Acceso concedido', fino: 'HOLA ', letras: 'KOBA', nombre: 'Modo desarrollador' },
};
function aplicarTextos(variante) {
  const t = textos[variante];
  intro.querySelector('.typed span').textContent = t.tipeado;
  intro.querySelector('.label--tl').textContent = t.esquina;
  intro.querySelector('.name').textContent = t.nombre;
  const titulo = intro.querySelector('.title');
  const palabra = `${t.fino.trim()}${t.fino.endsWith(' ') ? ' ' : ''}${t.letras}.`;
  titulo.dataset.text = palabra;
  titulo.querySelector('.sr-only').textContent = palabra;
  const visible = titulo.querySelector('[aria-hidden="true"]');
  visible.replaceChildren();
  const fino = document.createElement('span');
  fino.className = 'thin';
  fino.textContent = t.fino;
  visible.append(fino);
  for (const letra of t.letras) {
    const l = document.createElement('span');
    l.className = 'l';
    l.textContent = letra;
    visible.append(l);
  }
  const punto = document.createElement('span');
  punto.className = 'period';
  punto.innerHTML = '<span class="iris"></span>';
  visible.append(punto);
  iris = punto.firstChild;
}

// Lo usa js/sitio.js cuando se ingresa bien la credencial de desarrollador
window.reproducirIntro = (variante = 'normal') => {
  aplicarTextos(variante);
  play();
};

intro.querySelector('.skip').addEventListener('click', finish);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') finish();
});
addEventListener('resize', () => {
  if (raiz.classList.contains('con-intro')) setCover();
});
document.querySelector('.repetir').addEventListener('click', () => window.reproducirIntro(
  raiz.classList.contains('modo-dev') ? 'dev' : 'normal'));

if (raiz.classList.contains('con-intro')) play();
