// Comportamiento del sitio: cinta de tecnologías, deslizamiento entre secciones, selector
// lateral, tarjetas de la portada, proyectos, carga diferida del 3D y easter egg.
const documento = document.documentElement;
const reducido = matchMedia('(prefers-reduced-motion: reduce)');
const limitar = (v, min = 0, max = 1) => Math.min(Math.max(v, min), max);
const enIntro = () => documento.classList.contains('con-intro');

/* ---------- Cinta de tecnologías ---------- */
{
  const cinta = document.getElementById('cinta-tecnologias');
  const pista = cinta.querySelector('.cinta-pista');
  const lista = pista.querySelector('.cinta-lista');
  const pausa = document.querySelector('.pausa');
  const copiar = () => {
    const copia = lista.cloneNode(true);
    copia.removeAttribute('aria-label');
    copia.setAttribute('aria-hidden', 'true');
    copia.inert = true;
    copia.classList.add('cinta-copia');
    pista.append(copia);
  };
  cinta.classList.add('cinta--animada');
  // Animada, la cinta se desplaza: se puede enfocar y mover con las flechas
  cinta.tabIndex = 0;
  cinta.setAttribute('role', 'region');
  cinta.setAttribute('aria-label', 'Tecnologías: se mueve con las flechas');
  // La animación corre la mitad de la pista: cada mitad tiene que cubrir la pantalla entera.
  // Se rearma al cambiar de perfil, porque cada perfil muestra otras tecnologías.
  const armar = () => {
    pista.querySelectorAll('.cinta-copia').forEach((c) => c.remove());
    const mitades = Math.max(1, Math.ceil(innerWidth * 1.1 / Math.max(lista.scrollWidth, 1)));
    for (let i = 1; i < mitades * 2; i++) copiar();
  };
  // La mitad de la pista se mide al armarla, no en cada cuadro
  let anchoMitad = 0;
  const medir = () => { anchoMitad = pista.scrollWidth / 2; };
  armar();
  medir();
  document.addEventListener('perfil', () => { armar(); medir(); });
  addEventListener('resize', medir);

  /* La cinta es un carril con scroll: avanza sola y además se puede deslizar a mano
     (dedo, trackpad o arrastrando con el mouse). Si la persona la mueve o abre un nombre,
     queda en pausa y el botón pasa a "Reanudar"; al reanudar se cierran los nombres. */
  // Con movimiento reducido la cinta queda quieta (y el CSS esconde el botón)
  let pausada = reducido.matches;
  let posicion = 0;
  let puesto = 0;
  const mitad = () => anchoMitad;
  const rotularPausa = () => {
    pausa.classList.toggle('pausa--detenida', pausada);
    pausa.querySelector('.pausa-texto').textContent = pausada ? 'Reanudar la cinta' : 'Pausar la cinta';
  };
  const detener = () => {
    if (pausada) return;
    pausada = true;
    rotularPausa();
  };
  const reanudar = () => {
    pausada = false;
    pista.querySelectorAll('.tec--abierta').forEach((t) => t.classList.remove('tec--abierta'));
    rotularPausa();
    seguir();
  };
  pausa.addEventListener('click', () => (pausada ? reanudar() : detener()));
  rotularPausa();
  reducido.addEventListener('change', () => (reducido.matches ? detener() : reanudar()));

  // El avance solo corre mientras la cinta está en pantalla, sin pausa y con la pestaña a la vista
  let aLaVista = false;
  let corriendo = false;
  let previo = 0;
  const avanzar = (ahora) => {
    if (pausada || !aLaVista || document.hidden) { corriendo = false; return; }
    const dt = Math.min(ahora - previo, 50);
    previo = ahora;
    // Misma velocidad que tenía la animación: media pista cada 70 s
    posicion += mitad() / 70000 * dt;
    cinta.scrollLeft = posicion;
    // El navegador redondea el scroll a píxeles: se guarda lo que quedó para no confundirlo con la persona
    puesto = cinta.scrollLeft;
    requestAnimationFrame(avanzar);
  };
  function seguir() {
    if (corriendo || pausada || !aLaVista || document.hidden) return;
    corriendo = true;
    previo = performance.now();
    requestAnimationFrame(avanzar);
  }
  new IntersectionObserver(([e]) => { aLaVista = e.isIntersecting; seguir(); }).observe(cinta);
  document.addEventListener('visibilitychange', seguir);
  cinta.addEventListener('scroll', () => {
    // Un scroll que no puso el código lo hizo la persona: la cinta se pausa
    if (Math.abs(cinta.scrollLeft - puesto) > 1) detener();
    // Vuelta sin cortes: la pista está duplicada, así que saltar media pista no se nota
    const m = mitad();
    if (cinta.scrollLeft >= m) cinta.scrollLeft -= m;
    else if (cinta.scrollLeft < 1) cinta.scrollLeft += m;
    posicion = puesto = cinta.scrollLeft;
  }, { passive: true });
  // El gesto de la persona pausa en el acto, antes de que el avance automático lo pise
  cinta.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) detener(); }, { passive: true });
  cinta.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') detener(); });
  let toque = null;
  cinta.addEventListener('touchstart', (e) => { toque = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }, { passive: true });
  cinta.addEventListener('touchmove', (e) => {
    if (!toque) return;
    const dx = Math.abs(e.touches[0].clientX - toque.x);
    if (dx > 6 && dx > Math.abs(e.touches[0].clientY - toque.y)) { detener(); toque = null; }
  }, { passive: true });
  // Al cambiar de perfil se rearma la pista: el salto de scroll no es de la persona
  document.addEventListener('perfil', () => { posicion = puesto = cinta.scrollLeft; });

  // Con el mouse se arrastra con la mano; un clic corto sigue abriendo el nombre del ícono
  let agarre = null;
  let arrastrada = false;
  cinta.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    agarre = { x: e.clientX, inicio: cinta.scrollLeft, id: e.pointerId };
    arrastrada = false;
  });
  cinta.addEventListener('pointermove', (e) => {
    if (!agarre || e.pointerId !== agarre.id) return;
    const dx = e.clientX - agarre.x;
    if (!arrastrada && Math.abs(dx) < 5) return;
    if (!arrastrada) { arrastrada = true; detener(); cinta.setPointerCapture(e.pointerId); cinta.classList.add('cinta--arrastrando'); }
    cinta.scrollLeft = agarre.inicio - dx;
  });
  const soltarCinta = () => { agarre = null; cinta.classList.remove('cinta--arrastrando'); };
  cinta.addEventListener('pointerup', soltarCinta);
  cinta.addEventListener('lostpointercapture', soltarCinta);
  cinta.addEventListener('dragstart', (e) => e.preventDefault());

  // Tocar un ícono lo estira con su nombre y pausa la cinta hasta que se reanude
  pista.addEventListener('click', (e) => {
    const tec = e.target.closest('.tec');
    if (!tec || arrastrada) return;
    pista.querySelectorAll('.tec--abierta').forEach((t) => t !== tec && t.classList.remove('tec--abierta'));
    tec.classList.toggle('tec--abierta');
    detener();
  });
}

/* ---------- Secciones ---------- */
const riel = document.querySelector('.riel');
const todosLosEnlaces = [...riel.querySelectorAll('a')];
// Solo cuentan las secciones del perfil elegido: las otras están ocultas
let enlacesRiel = [];
let secciones = [];
function medirSecciones() {
  enlacesRiel = todosLosEnlaces.filter((a) => document.querySelector(a.hash)?.getClientRects().length);
  secciones = enlacesRiel.map((a) => document.querySelector(a.hash));
  // Las secciones visibles se alternan de lado para entrar desde uno y otro costado
  secciones.forEach((s, i) => { s.dataset.lado = i % 2 ? 'izq' : 'der'; });
}
medirSecciones();
const arriba = (el) => el.getBoundingClientRect().top + scrollY;
const altoVista = () => innerHeight;
// Lo más abajo que puede quedar la sección i sin mostrar la siguiente
const finSeccion = (i) => arriba(secciones[i]) + Math.max(0, secciones[i].offsetHeight - altoVista());
const seccionActual = () => {
  const y = scrollY + altoVista() / 2;
  let actual = 0;
  secciones.forEach((s, i) => { if (arriba(s) <= y) actual = i; });
  return actual;
};

/* ---------- Deslizamiento entre secciones ----------
   Un resorte con amortiguación crítica lleva el scroll hasta la sección: arranca en el acto,
   frena sin rebotar y se puede redirigir a mitad de camino. Con movimiento reducido
   (o sin JavaScript) queda el acomodo del navegador. */
const deslizar = (() => {
  let objetivo = null;
  let velocidad = 0;
  let posicion = 0;
  let corriendo = false;
  let ultimo = 0;
  const rigidez = 85;           // período de ~0,7 s
  const amortiguacion = 2 * Math.sqrt(rigidez);

  function cuadro(ahora) {
    if (objetivo === null) { corriendo = false; return; }
    const dt = Math.min((ahora - ultimo) / 1000, 1 / 30);
    ultimo = ahora;
    const aceleracion = rigidez * (objetivo - posicion) - amortiguacion * velocidad;
    velocidad += aceleracion * dt;
    posicion += velocidad * dt;
    if (Math.abs(objetivo - posicion) < 0.5 && Math.abs(velocidad) < 8) {
      posicion = objetivo;
      objetivo = null;
    }
    scrollTo(0, posicion);
    requestAnimationFrame(cuadro);
  }

  return {
    a(y) {
      y = limitar(Math.round(y), 0, documento.scrollHeight - altoVista());
      if (reducido.matches) { scrollTo({ top: y, behavior: 'instant' }); return; }
      if (objetivo === null) { posicion = scrollY; velocidad = 0; }
      objetivo = y;
      if (!corriendo) {
        corriendo = true;
        ultimo = performance.now();
        requestAnimationFrame(cuadro);
      }
    },
    cancelar() { objetivo = null; },
    get activo() { return objetivo !== null; },
    get destino() { return objetivo; },
  };
})();

function irASeccion(i, { alFinal = false } = {}) {
  i = limitar(i, 0, secciones.length - 1);
  deslizar.a(alFinal ? finSeccion(i) : arriba(secciones[i]));
}

// Se puede deslizar solo con la página libre: sin intro, sin diálogos y sin movimiento reducido
const puedeDeslizar = () => !enIntro() && !reducido.matches && !document.querySelector('dialog[open]');

{
  // Índice de la sección a la que se va (o en la que se está)
  const indiceBase = () => {
    if (deslizar.activo) {
      const d = deslizar.destino;
      let mejor = 0;
      secciones.forEach((s, i) => { if (arriba(s) <= d + 2) mejor = i; });
      return mejor;
    }
    return seccionActual();
  };

  // Rueda y trackpad: un gesto pasa una sección. La inercia del trackpad se ignora
  // hasta que la rueda queda quieta un momento.
  let bloqueada = false;
  let quieta;
  let acumulado = 0;
  let ultimaRueda = -Infinity;
  let gestoEnLab = false;
  addEventListener('wheel', (e) => {
    if (!puedeDeslizar() || e.ctrlKey) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (e.target.closest?.('.info-app')) return;
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? altoVista() : 1);
    const dir = Math.sign(delta);
    if (!dir) return;
    // La página de muestra del laboratorio tiene su propio scroll: baja adentro hasta su borde.
    // Solo si el gesto empezó sobre la muestra y se ve entera: si la rueda venía pasando
    // secciones y el mouse cae encima, la página sigue de largo.
    const nuevoGesto = e.timeStamp - ultimaRueda > 220;
    ultimaRueda = e.timeStamp;
    let interno = e.target.closest?.('.lab-sitio');
    if (nuevoGesto) gestoEnLab = !!interno;
    if (interno) {
      const r = interno.getBoundingClientRect();
      if (!gestoEnLab || r.top < -2 || r.bottom > altoVista() + 2) interno = null;
    }
    if (interno && (dir > 0 ? interno.scrollTop + interno.clientHeight < interno.scrollHeight - 1 : interno.scrollTop > 0)) return;
    const i = indiceBase();
    // En una sección más alta que la pantalla se baja libre hasta llegar al borde
    if (!deslizar.activo && secciones[i].offsetHeight > altoVista() + 4) {
      const r = secciones[i].getBoundingClientRect();
      if (dir > 0 && r.bottom > altoVista() + 2) { bloqueada = false; return; }
      if (dir < 0 && r.top < -2) { bloqueada = false; return; }
    }
    e.preventDefault();
    clearTimeout(quieta);
    quieta = setTimeout(() => { bloqueada = false; acumulado = 0; }, 180);
    if (bloqueada) return;
    acumulado += delta;
    if (Math.abs(acumulado) < 24) return;
    acumulado = 0;
    bloqueada = true;
    const siguiente = i + dir;
    if (siguiente < 0 || siguiente >= secciones.length) return;
    // Al subir a una sección alta, se llega a su final
    irASeccion(siguiente, { alFinal: dir < 0 });
  }, { passive: false });

  // Teclado: avance de página
  addEventListener('keydown', (e) => {
    if (!puedeDeslizar() || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable], .carrusel, .grupos-proyectos, .riel, .lab-sitio, [popover]')) return;
    const teclas = { PageDown: 1, PageUp: -1, ' ': e.shiftKey ? -1 : 1, Home: 'inicio', End: 'fin' };
    if (!(e.key in teclas)) return;
    if (e.key === ' ' && e.target.closest?.('button, a, summary')) return;
    e.preventDefault();
    const t = teclas[e.key];
    if (t === 'inicio') return irASeccion(0);
    if (t === 'fin') return irASeccion(secciones.length - 1);
    irASeccion(indiceBase() + t, { alFinal: t < 0 });
  });

  // Toque, barra de desplazamiento y flechas: al terminar, se acomoda en la sección más cercana
  let tocando = false;
  let yInicio = scrollY;
  // Velocidad del dedo al soltar: un deslizamiento rápido pasa de sección aunque recorra poco
  let dedo = null;
  let envion = 0;
  addEventListener('touchstart', (e) => {
    tocando = true; deslizar.cancelar(); yInicio = scrollY;
    dedo = { y: e.touches[0].clientY, t: e.timeStamp, v: 0 };
    envion = 0;
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (!dedo) return;
    const y = e.touches[0].clientY;
    const dt = e.timeStamp - dedo.t;
    if (dt > 0) dedo.v = (dedo.y - y) / dt; // px/ms, positivo hacia abajo
    dedo.y = y; dedo.t = e.timeStamp;
  }, { passive: true });
  addEventListener('touchend', (e) => {
    tocando = false;
    // Si el dedo quedó quieto antes de soltar, no hay envión
    if (dedo && e.timeStamp - dedo.t < 100 && Math.abs(dedo.v) > 0.5) envion = Math.sign(dedo.v);
    dedo = null;
  }, { passive: true });
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') deslizar.cancelar(); }, { passive: true });

  // Momento del último foco puesto con Tab, para no esconder lo enfocado al acomodar.
  // Tab frena el deslizamiento en curso: si no, le gana al scroll que lleva el foco a la vista.
  let focoTeclado = -Infinity;
  let tabEn = -Infinity;
  addEventListener('keydown', (e) => { if (e.key === 'Tab') tabEn = performance.now(); }, true);
  document.addEventListener('focusin', () => {
    if (performance.now() - tabEn > 150) return;
    focoTeclado = performance.now();
    deslizar.cancelar();
  });

  function acomodar() {
    if (!puedeDeslizar() || deslizar.activo || tocando) return;
    const impulso = envion;
    envion = 0;
    const y = scrollY;
    const dir = Math.sign(y - yInicio);
    yInicio = y;
    // Tramo entre el final de la sección i y el comienzo de la i+1
    for (let i = 0; i < secciones.length; i++) {
      const fin = finSeccion(i);
      const proxima = secciones[i + 1] ? arriba(secciones[i + 1]) : Infinity;
      if (y < arriba(secciones[i]) - 1) continue;
      if (y <= fin + 1) return; // adentro de la sección: no hay nada que acomodar
      if (y < proxima - 1) {
        const avance = (y - fin) / (proxima - fin);
        const rapido = impulso !== 0 && impulso === dir;
        const umbral = dir > 0 ? (rapido ? 0.02 : 0.18) : dir < 0 ? (rapido ? 0.98 : 0.82) : 0.5;
        let elegido = avance > umbral ? proxima : fin;
        // Si el scroll lo hizo el foco del teclado, se acomoda donde el elemento enfocado siga a la vista
        const enfocado = document.activeElement;
        if (performance.now() - focoTeclado < 1000 && enfocado && enfocado !== document.body) {
          const r = enfocado.getBoundingClientRect();
          const visible = (c) => r.top + y >= c - 1 && r.bottom + y <= c + altoVista() + 1;
          if (!visible(elegido)) {
            const otro = elegido === fin ? proxima : fin;
            if (!visible(otro)) return;
            elegido = otro;
          }
        }
        deslizar.a(elegido);
        return;
      }
    }
  }
  let esperaFin;
  const alTerminar = () => { clearTimeout(esperaFin); acomodar(); };
  if ('onscrollend' in window) addEventListener('scrollend', alTerminar);
  else addEventListener('scroll', () => { clearTimeout(esperaFin); esperaFin = setTimeout(acomodar, 140); }, { passive: true });

  // Enlaces internos (riel, flecha de la portada, "ver el proyecto")
  document.addEventListener('click', (e) => {
    const enlace = e.target.closest('a[href^="#"]');
    if (!enlace || enlace.classList.contains('saltar-al-contenido')) return;
    const destino = document.querySelector(enlace.hash);
    const i = secciones.indexOf(destino);
    if (i < 0) return;
    e.preventDefault();
    if (enlace.dataset.abrir) window.abrirProyecto?.(enlace.dataset.abrir);
    if (reducido.matches) destino.scrollIntoView({ behavior: 'instant' });
    else irASeccion(i);
    destino.focus({ preventScroll: true });
  });

  // Al cambiar el tamaño de la ventana, la sección actual vuelve a su lugar
  // En el teléfono, mostrar u ocultar la barra del navegador cambia solo el alto: ahí no se mueve nada.
  // Solo un cambio de ancho (girar el teléfono, achicar la ventana) reacomoda la sección actual.
  let pantallaActual = 0;
  const anotarPantalla = () => { if (!deslizar.activo) pantallaActual = seccionActual(); };
  if ('onscrollend' in window) addEventListener('scrollend', anotarPantalla);
  else {
    let esperaPantalla;
    addEventListener('scroll', () => { clearTimeout(esperaPantalla); esperaPantalla = setTimeout(anotarPantalla, 140); }, { passive: true });
  }
  let anchoPrevio = innerWidth;
  let esperaResize;
  addEventListener('resize', () => {
    clearTimeout(esperaResize);
    esperaResize = setTimeout(() => {
      if (innerWidth !== anchoPrevio && !enIntro()) scrollTo({ top: arriba(secciones[pantallaActual]), behavior: 'instant' });
      anchoPrevio = innerWidth;
      actualizarRiel();
    }, 120);
  });
}

/* ---------- Selector lateral ----------
   Marca la sección actual. Queda fijo a la derecha. */
const pantallaBaja = matchMedia('(orientation: landscape) and (height < 30rem)');
const actualizarRiel = () => {
  const actual = seccionActual();
  todosLosEnlaces.forEach((a) => a.setAttribute('aria-current', a === enlacesRiel[actual] ? 'true' : 'false'));
  // La flecha de la sección al frente vuelve a empujar cada vez que se llega
  secciones.forEach((s, i) => s.classList.toggle('pantalla--actual', i === actual));
  // En la portada el índice queda abierto, con los nombres a la vista; después se cierra solo.
  // En una pantalla baja (teléfono acostado) queda cerrado para no tapar la portada.
  riel.classList.toggle('riel--abierto', actual === 0 && !pantallaBaja.matches);
};

{
  let pedido = false;
  addEventListener('scroll', () => {
    if (pedido) return;
    pedido = true;
    requestAnimationFrame(() => { pedido = false; actualizarRiel(); });
  }, { passive: true });
  actualizarRiel();
}

/* ---------- Perfil: programador o ingeniería ----------
   El CSS oculta lo del otro perfil con :has(); acá se guarda la elección y se avisa al resto
   (secciones, cinta, riel, proyectos) con el evento "perfil". */
{
  const radios = [...document.querySelectorAll('[name="perfil"]')];
  const elegir = (valor) => {
    const radio = radios.find((r) => r.value === valor);
    if (radio && !radio.checked) radio.checked = true;
  };
  const avisar = () => {
    medirSecciones();
    // Un proyecto abierto del otro perfil se cierra
    const abierto = document.querySelector('#detalle:not([hidden]) .ficha:not([hidden])');
    const boton = abierto && document.querySelector(`.proyecto[data-proyecto="${abierto.dataset.proyecto}"]`);
    if (boton && !boton.getClientRects().length) document.querySelector('#detalle .volver')?.click();
    document.dispatchEvent(new Event('perfil'));
    actualizarRiel();
  };
  try { elegir(localStorage.getItem('perfil')); } catch {}
  // Un enlace directo a una sección del otro perfil cambia de perfil
  const destino = location.hash && document.querySelector(location.hash)?.closest('[data-solo]');
  if (destino) elegir(destino.dataset.solo);
  medirSecciones();
  for (const r of radios) {
    r.addEventListener('change', () => {
      try { localStorage.setItem('perfil', r.value); } catch {}
      avisar();
    });
  }
}

/* ---------- Tarjetas de la portada ---------- */
{
  const tarjetas = document.querySelector('.tarjetas');
  const foto = tarjetas.querySelector('.tarjeta-foto');
  const rotular = () => foto.setAttribute('aria-label', tarjetas.classList.contains('ver-github') ? 'Volver a mostrar mi foto' : 'Mostrar mi tarjeta de GitHub');
  let recienArrastrada = false;
  // Con toque o teclado: tocar la foto la gira y muestra GitHub
  foto.addEventListener('click', () => {
    if (recienArrastrada) return;
    tarjetas.classList.toggle('ver-github');
    rotular();
  });

  /* Arrastrar de costado: la tarjeta de adelante sigue al dedo o al mouse y, si se la tira
     lo suficiente (o rápido), pasa atrás y la otra queda al frente. */
  let inicio = null;
  tarjetas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    inicio = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, activo: false };
  });
  tarjetas.addEventListener('pointermove', (e) => {
    if (!inicio || e.pointerId !== inicio.id) return;
    const dx = e.clientX - inicio.x;
    if (!inicio.activo) {
      // Recién con unos píxeles de lado (y más de lado que de alto) empieza el arrastre
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - inicio.y)) return;
      inicio.activo = true;
      tarjetas.classList.add('arrastrando');
      tarjetas.setPointerCapture(e.pointerId);
    }
    inicio.dx = dx;
    tarjetas.style.setProperty('--arrastre', `${dx}px`);
    tarjetas.style.setProperty('--arrastre-giro', `${limitar(dx / 25, -10, 10)}deg`);
  });
  const soltar = () => {
    if (!inicio) return;
    const { activo, dx = 0, t } = inicio;
    inicio = null;
    if (!activo) return;
    const rapido = Math.abs(dx) / Math.max(performance.now() - t, 1) > 0.5;
    tarjetas.classList.remove('arrastrando');
    tarjetas.style.removeProperty('--arrastre');
    tarjetas.style.removeProperty('--arrastre-giro');
    if (Math.abs(dx) > 60 || rapido) {
      tarjetas.classList.toggle('ver-github');
      rotular();
    }
    // El clic que llega al soltar no tiene que volver a girarlas ni abrir GitHub
    recienArrastrada = true;
    setTimeout(() => { recienArrastrada = false; }, 60);
  };
  tarjetas.addEventListener('pointerup', soltar);
  tarjetas.addEventListener('pointercancel', soltar);
  // Solo cuenta la captura de las tarjetas: al tomarla, el dedo deja la de la foto, y ese aviso
  // llega hasta acá desde adentro; si se lo tomara como soltar, el arrastre se cortaría al empezar
  tarjetas.addEventListener('lostpointercapture', (e) => { if (e.target === tarjetas) soltar(); });
  // GitHub abre su enlace solo cuando está adelante; si está atrás, tocarla la trae al frente
  tarjetas.querySelector('.tarjeta-github').addEventListener('click', (e) => {
    if (recienArrastrada) { e.preventDefault(); return; }
    if (!tarjetas.classList.contains('ver-github')) {
      e.preventDefault();
      tarjetas.classList.add('ver-github');
      rotular();
    }
  });

  /* Scroll de costado (dos dedos en el trackpad o rueda lateral): la de adelante se corre con
     el gesto y, pasado el umbral, cambia. Un gesto cambia una sola vez. */
  let lateral = 0;
  let usado = false;
  let quieto;
  tarjetas.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    // Que el gesto no navegue hacia atrás ni mueva la página
    e.preventDefault();
    clearTimeout(quieto);
    quieto = setTimeout(() => {
      lateral = 0;
      usado = false;
      tarjetas.classList.remove('arrastrando');
      tarjetas.style.removeProperty('--arrastre');
      tarjetas.style.removeProperty('--arrastre-giro');
    }, 160);
    if (usado) return;
    lateral = limitar(lateral - e.deltaX, -120, 120);
    tarjetas.classList.add('arrastrando');
    tarjetas.style.setProperty('--arrastre', `${lateral}px`);
    tarjetas.style.setProperty('--arrastre-giro', `${lateral / 25}deg`);
    if (Math.abs(lateral) > 70) {
      usado = true;
      tarjetas.classList.remove('arrastrando');
      tarjetas.style.removeProperty('--arrastre');
      tarjetas.style.removeProperty('--arrastre-giro');
      tarjetas.classList.toggle('ver-github');
      rotular();
    }
  }, { passive: false });
  // Que el navegador no arrastre la imagen ni el enlace como archivo
  tarjetas.addEventListener('dragstart', (e) => e.preventDefault());
}

/* ---------- Proyectos: al elegir uno, el selector sube y se abre abajo ---------- */
{
  const seccion = document.getElementById('proyectos');
  const botones = [...seccion.querySelectorAll('.proyecto')];
  const detalle = seccion.querySelector('.detalle');
  const fichas = [...detalle.querySelectorAll('.ficha')];
  const escenario = detalle.querySelector('.escenario');
  const carruseles = [...escenario.querySelectorAll('.carrusel')];
  const leyenda = escenario.querySelector('.escenario-leyenda');
  const leyendas3d = {
    'automicro:auto': 'Auto Micro armado · arrastrá para girarlo',
    'automicro:placa': 'Placa V2 con dos ESP · arrastrá para girarla',
    'robotica2:auto': 'Auto de Robótica II con el brazo · arrastrá para girarlo',
    'robotica2:brazo': 'El brazo toma la pieza y la deja · arrastrá para girarlo',
  };
  let abierto = null;

  // Orden de entrada de las pastillas
  fichas.forEach((f) => f.querySelectorAll('.pildoras li').forEach((li, n) => li.style.setProperty('--n', n)));

  /* Carrusel de cada proyecto: deslizar, flechas y puntitos.
     El punto se mueve en vivo mientras se desliza; el resto (flechas, anuncio, 3D) se
     actualiza cuando la pista se asienta. */
  function armarCarrusel(carrusel) {
    const pista = carrusel.querySelector('.carrusel-pista');
    const diapos = [...pista.children];
    const estado = carrusel.querySelector('[role="status"]');
    const flechas = [...carrusel.querySelectorAll('.carrusel-flecha')];
    const puntos = diapos.map((d) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `Ir a: ${d.dataset.nombre}`);
      carrusel.querySelector('.carrusel-puntos')?.append(b);
      return b;
    });
    let marcado = -1;
    let asentado = -1;
    let pendiente = null;

    const cercana = () => {
      const centro = pista.scrollLeft + pista.clientWidth / 2;
      let mejor = 0;
      diapos.forEach((d, i) => {
        if (Math.abs(d.offsetLeft + d.offsetWidth / 2 - centro) < Math.abs(diapos[mejor].offsetLeft + diapos[mejor].offsetWidth / 2 - centro)) mejor = i;
      });
      return mejor;
    };
    // El 3D queda fijo detrás de la pista: entre dos vistas 3D del mismo proyecto no se
    // recarga, solo cambia la vista (despiece, acercamiento al brazo). Cambia apenas se decide.
    const mostrarEscena = (i) => {
      if (carrusel.hidden) return;
      const d = diapos[i];
      if (d.dataset.tipo === '3d') {
        escenario.dataset.tipo = '3d';
        escenario.dataset.vista = d.dataset.vista;
        leyenda.textContent = leyendas3d[`${carrusel.dataset.proyecto}:${d.dataset.vista}`] ?? '';
        cargar3D();
      } else {
        escenario.dataset.tipo = 'medio';
        leyenda.textContent = '';
      }
    };
    const marcar = (i) => {
      if (i === marcado) return;
      marcado = i;
      puntos.forEach((b, n) => b.setAttribute('aria-current', String(n === i)));
      mostrarEscena(i);
    };
    const ir = (i) => {
      i = Math.max(0, Math.min(diapos.length - 1, i));
      pendiente = i;
      marcar(i);
      const d = diapos[i];
      pista.scrollBy({ left: d.offsetLeft + d.offsetWidth / 2 - (pista.scrollLeft + pista.clientWidth / 2), behavior: reducido.matches ? 'instant' : 'smooth' });
    };
    function asentar({ anunciar = true } = {}) {
      pendiente = null;
      const i = cercana();
      marcar(i);
      const [antes, despues] = flechas;
      if (antes) {
        const foco = document.activeElement;
        antes.disabled = i === 0;
        despues.disabled = i === diapos.length - 1;
        // Si la flecha con foco se apaga, el foco pasa a la otra
        if (foco === antes && antes.disabled) despues.focus();
        if (foco === despues && despues.disabled) antes.focus();
      }
      diapos.forEach((d, n) => d.classList.toggle('diapo-actual', n === i));
      if (anunciar && i !== asentado) estado.textContent = `Diapositiva ${i + 1} de ${diapos.length}: ${diapos[i].dataset.nombre}`;
      asentado = i;
      mostrarEscena(i);
    }

    let cuadro = 0;
    let respaldo;
    pista.addEventListener('scroll', () => {
      if (pendiente === null && !cuadro) cuadro = requestAnimationFrame(() => { cuadro = 0; marcar(cercana()); });
      if (!('onscrollend' in window)) { clearTimeout(respaldo); respaldo = setTimeout(asentar, 120); }
    }, { passive: true });
    pista.addEventListener('scrollend', () => asentar());
    flechas.forEach((f) => f.addEventListener('click', () => ir((pendiente ?? cercana()) + Number(f.dataset.dir))));
    puntos.forEach((b, i) => b.addEventListener('click', () => ir(i)));

    carrusel.reiniciar = () => {
      pista.scrollTo({ left: 0, behavior: 'instant' });
      asentado = -1;
      marcado = -1;
      asentar({ anunciar: false });
    };
    carrusel.asentar = asentar;
  }
  carruseles.forEach(armarCarrusel);

  // Pantalla OLED: el cursor recorre el menú como en el auto, solo mientras se la ve
  escenario.querySelectorAll('.oled-lista').forEach((lista) => {
    const items = [...lista.children];
    const diapo = lista.closest('.diapo');
    let i = 0;
    const pintar = () => {
      items.forEach((li, n) => li.classList.toggle('oled-cursor', n === i));
      // La ventana muestra 4 renglones: baja cuando el cursor pasa el último visible
      lista.style.translate = `0 calc(var(--renglon) * ${-Math.max(0, i - 3)})`;
    };
    pintar();
    setInterval(() => {
      if (reducido.matches || document.hidden || !diapo.classList.contains('diapo-actual') || diapo.closest('.carrusel').hidden) return;
      i = (i + 1) % items.length;
      pintar();
    }, 1400);
  });
  // Al cambiar el tamaño, la pista vuelve a quedar centrada en su diapositiva
  new ResizeObserver(() => carruseles.find((c) => !c.hidden)?.asentar({ anunciar: false })).observe(escenario);

  function cambiar(id) {
    abierto = id;
    seccion.classList.toggle('con-detalle', Boolean(id));
    detalle.hidden = !id;
    botones.forEach((b) => b.setAttribute('aria-expanded', String(b.dataset.proyecto === id)));
    fichas.forEach((f) => { f.hidden = f.dataset.proyecto !== id; });
    if (!id) return;
    const acento = botones.find((b) => b.dataset.proyecto === id).style.getPropertyValue('--acento');
    detalle.style.setProperty('--acento-proyecto', acento);
    escenario.dataset.proyecto = id;
    carruseles.forEach((c) => { c.hidden = c.dataset.proyecto !== id; });
    carruseles.find((c) => c.dataset.proyecto === id)?.reiniciar();
  }

  function transicion(id, foco) {
    const actualizar = () => cambiar(id);
    if (!document.startViewTransition || reducido.matches) {
      actualizar();
      foco()?.focus({ preventScroll: true });
      return;
    }
    const t = document.startViewTransition(actualizar);
    t.finished.finally(() => foco()?.focus({ preventScroll: true }));
  }

  const tituloDe = (id) => fichas.find((f) => f.dataset.proyecto === id)?.querySelector('h3');

  botones.forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.proyecto;
    if (id === abierto) return;
    // Entre proyectos ya abiertos alcanza con cambiar el contenido
    transicion(id, () => tituloDe(id));
    // Que la pastilla elegida quede a la vista en la fila
    requestAnimationFrame(() => b.scrollIntoView({ block: 'nearest', inline: 'nearest', container: 'nearest' }));
  }));
  detalle.querySelector('.volver').addEventListener('click', () => {
    const previo = abierto;
    transicion(null, () => botones.find((b) => b.dataset.proyecto === previo));
  });

  window.abrirProyecto = (id) => { if (id !== abierto) cambiar(id); };
}

/* ---------- 3D: se carga cuando falta poco para verlo ---------- */
let cargarEscenas = null;
// La misma versión que index.html le puso a este archivo, para no cargar un escenas.js viejo de la caché
const versionSitio = document.currentScript ? new URL(document.currentScript.src).search : '';
function cargar3D() {
  cargarEscenas ??= import(`./escenas.js${versionSitio}`).catch(() => {
    document.querySelectorAll('.visor-estado').forEach((v) => { v.textContent = 'No se pudo cargar el modelo 3D'; });
  });
  return cargarEscenas;
}
{
  const visores = document.querySelectorAll('.visor, .lab-hero, .perfil-fondo');
  const observador = new IntersectionObserver((entradas) => {
    if (!entradas.some((e) => e.isIntersecting)) return;
    observador.disconnect();
    cargar3D();
  }, { rootMargin: '100% 0px' });
  visores.forEach((v) => observador.observe(v));
}

/* ---------- Entradas de costado ----------
   Cada .entrar recibe .visto cuando asoma en pantalla y lo pierde cuando sale del todo,
   así vuelve a entrar la próxima vez. La animación (CSS) corre por tiempo y siempre termina. */
{
  const entradas = document.querySelectorAll('.entrar');
  const aparece = new IntersectionObserver((lista) => {
    for (const e of lista) if (e.isIntersecting) e.target.classList.add('visto');
  }, { rootMargin: '0px 0px -8% 0px' });
  const sale = new IntersectionObserver((lista) => {
    for (const e of lista) if (!e.isIntersecting) e.target.classList.remove('visto');
  });
  entradas.forEach((el) => { aparece.observe(el); sale.observe(el); });
}

/* ---------- Modo claro y oscuro ----------
   Sin elección sigue al sistema. El botón pasa al modo contrario del que se ve: si ese modo
   es el del sistema, se borra la elección (vuelve a seguirlo); si no, se guarda.
   El cambio se abre en un círculo desde el botón, con una transición de vista. */
{
  const meta = document.querySelector('meta[name="color-scheme"]');
  const boton = document.querySelector('.modo');
  const sistemaOscuro = matchMedia('(prefers-color-scheme: dark)');
  const leer = () => { try { return localStorage.getItem('modo-color'); } catch { return null; } };
  const visible = () => {
    const guardado = leer();
    if (guardado === 'light' || guardado === 'dark') return guardado;
    return sistemaOscuro.matches ? 'dark' : 'light';
  };
  const aplicar = (modo) => {
    const delSistema = sistemaOscuro.matches ? 'dark' : 'light';
    try {
      if (modo === delSistema) localStorage.removeItem('modo-color');
      else localStorage.setItem('modo-color', modo);
    } catch {}
    meta.content = modo === delSistema ? 'light dark' : modo;
  };

  boton?.addEventListener('click', () => {
    const destino = visible() === 'dark' ? 'light' : 'dark';
    if (!document.startViewTransition || reducido.matches) { aplicar(destino); return; }
    const r = boton.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const radio = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.documentElement.classList.add('cambiando-modo');
    const transicion = document.startViewTransition(() => aplicar(destino));
    transicion.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radio}px at ${x}px ${y}px)`] },
        { duration: 700, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(() => {});
    transicion.finished.finally(() => document.documentElement.classList.remove('cambiando-modo'));
  });

  // Si se cambia en otra pestaña, esta también
  addEventListener('storage', (e) => { if (e.key === 'modo-color') meta.content = e.newValue ?? 'light dark'; });
}

/* ---------- Páginas web: laboratorio ----------
   El estilo, los efectos y el tema los resuelve el CSS con :has(). Acá van el parallax
   con el mouse y el juego de las seis cosas para descubrir. */
{
  const lab = document.querySelector('.lab');
  if (lab) {
    const ventana = lab.querySelector('.lab-ventana');
    const sitio = lab.querySelector('.lab-sitio');
    const cuenta = lab.querySelector('.lab-cuenta');
    const premio = lab.querySelector('.lab-premio');
    const logros = [...lab.querySelectorAll('[data-logro]')];
    const vistos = new Set([lab.querySelector('[name="estilo"]:checked')?.value]);
    const apagados = new Set();

    const lograr = (id) => {
      const li = logros.find((l) => l.dataset.logro === id);
      if (!li || li.classList.contains('hecho')) return;
      li.classList.add('hecho');
      const hechos = logros.filter((l) => l.classList.contains('hecho')).length;
      cuenta.value = String(hechos);
      if (hechos === logros.length) premio.hidden = false;
    };

    lab.addEventListener('change', (e) => {
      const campo = e.target;
      if (campo.name === 'estilo') { vistos.add(campo.value); if (vistos.size >= 4) lograr('estilos'); }
      if (campo.name === 'tema') lograr('tema');
      if (campo.name === 'efecto') {
        if (!campo.checked) apagados.add(campo.value);
        else if (apagados.has(campo.value)) lograr('efecto');
      }
    });
    sitio.addEventListener('scroll', () => { if (sitio.scrollTop > sitio.clientHeight * 0.6) lograr('scroll'); }, { passive: true });

    // Girar el 3D: arrastrar un poco sobre el objeto
    const lienzo = lab.querySelector('.lab-3d');
    let inicio = null;
    lienzo.addEventListener('pointerdown', (e) => { inicio = { x: e.clientX, y: e.clientY }; });
    lienzo.addEventListener('pointermove', (e) => {
      if (inicio && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 30) { lograr('girar'); inicio = null; }
    });
    addEventListener('pointerup', () => { inicio = null; });

    // Parallax con el mouse: las capas siguen al puntero con un poco de retraso
    const conParallax = () => Boolean(lab.querySelector('[value="parallax"]:checked'));
    let objetivo = { x: 0, y: 0 };
    let actual = { x: 0, y: 0 };
    let recorrido = 0;
    let corriendo = false;
    const paso = () => {
      actual.x += (objetivo.x - actual.x) * 0.12;
      actual.y += (objetivo.y - actual.y) * 0.12;
      ventana.style.setProperty('--px', actual.x.toFixed(3));
      ventana.style.setProperty('--py', actual.y.toFixed(3));
      corriendo = Math.abs(objetivo.x - actual.x) + Math.abs(objetivo.y - actual.y) > 0.002;
      if (corriendo) requestAnimationFrame(paso);
    };
    const mover = (x, y) => {
      objetivo = { x, y };
      if (!corriendo) { corriendo = true; requestAnimationFrame(paso); }
    };
    ventana.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || reducido.matches || !conParallax()) return;
      const r = ventana.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      const y = ((e.clientY - r.top) / r.height - 0.5) * 2;
      recorrido += Math.hypot(x - objetivo.x, y - objetivo.y);
      if (recorrido > 1.5) lograr('parallax');
      mover(x, y);
    });
    ventana.addEventListener('pointerleave', () => mover(0, 0));
    // En pantallas táctiles el parallax se descubre bajando por la muestra
    sitio.addEventListener('scroll', () => { if (conParallax() && matchMedia('(pointer: coarse)').matches && sitio.scrollTop > 40) lograr('parallax'); }, { passive: true });
  }
}

/* ---------- Easter egg: código Konami con la info de la app abierta ---------- */
{
  const info = document.getElementById('info-app');
  const acceso = document.getElementById('acceso');
  const clave = document.getElementById('acceso-clave');
  const error = document.getElementById('acceso-error');
  // Solo se guarda el hash SHA-256 de la credencial
  const HASH = '4cf4c840b8e4bdb745f158a1077f0ad9e01b39848a06cb957fa5bca0473b0c8c';
  const konami = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let paso = 0;

  document.addEventListener('keydown', (e) => {
    if (!info.matches(':popover-open')) { paso = 0; return; }
    const tecla = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    paso = tecla === konami[paso] ? paso + 1 : (tecla === konami[0] ? 1 : 0);
    if (paso === konami.length) {
      paso = 0;
      info.hidePopover();
      error.textContent = '';
      clave.value = '';
      acceso.showModal();
    }
  });

  async function sha256(texto) {
    const datos = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
    return [...new Uint8Array(datos)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  // Enter o "Entrar" aceptan; "Cancelar" o Escape cierran. El modo desarrollador vive solo
  // en memoria: al recargar la página se pierde y hay que volver a identificarse.
  acceso.querySelector('.acceso-cancelar').addEventListener('click', () => acceso.close());
  acceso.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (await sha256(clave.value.trim()) !== HASH) {
      error.textContent = 'Credencial incorrecta.';
      clave.select();
      return;
    }
    acceso.close();
    documento.classList.add('modo-dev');
    document.querySelector('.insignia-dev').hidden = false;
    window.reproducirIntro?.('dev');
  });
}

/* ---------- Copiar el mail ---------- */
{
  // El botón declara qué copia con command/commandfor; donde el navegador todavía no tiene
  // Invoker Commands, un click hace lo mismo. Solo uno de los dos caminos queda activo.
  const timers = new WeakMap();
  let ultimoMensaje = '';

  function avisar(boton, ok) {
    const aviso = boton.nextElementSibling;
    clearTimeout(timers.get(boton));
    boton.removeAttribute('data-copiado');
    aviso.textContent = '';
    if (ok) boton.setAttribute('data-copiado', '');
    // A la derecha si entra antes del riel lateral; si no, arriba del botón
    const lugar = document.documentElement.clientWidth - 56 - boton.getBoundingClientRect().right;
    aviso.dataset.lado = lugar < 160 ? 'arriba' : '';
    let mensaje = ok ? 'Mail copiado' : 'No se pudo copiar';
    // VoiceOver no repite un mensaje igual al anterior: un espacio duro lo hace distinto
    if (mensaje === ultimoMensaje) mensaje += '\u00A0';
    ultimoMensaje = mensaje;
    requestAnimationFrame(() => { aviso.textContent = mensaje; });
    timers.set(boton, setTimeout(() => {
      boton.removeAttribute('data-copiado');
      aviso.textContent = '';
    }, 2000));
  }

  async function copiarTexto(boton, destino) {
    const texto = destino.innerText.trim();
    if (!texto) return;
    try {
      await navigator.clipboard.writeText(texto);
      avisar(boton, true);
    } catch {
      avisar(boton, false);
    }
  }

  if ('CommandEvent' in window) {
    // Los eventos command no burbujean: se escuchan en captura
    document.addEventListener('command', (e) => {
      if (e.command === '--copiar') copiarTexto(e.source, e.target);
    }, true);
  } else {
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented) return;
      const boton = e.target.closest('button[command="--copiar"]');
      const destino = boton && document.getElementById(boton.getAttribute('commandfor'));
      if (destino) copiarTexto(boton, destino);
    });
  }
}
