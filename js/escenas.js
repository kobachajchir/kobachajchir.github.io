// Escenas 3D del portfolio (Three.js). La carga js/sitio.js cuando falta poco para verlas.
// - 3D: el auto de Robótica II se arma pieza por pieza, con el mismo tiempo que la placa.
// - Electrónica: la placa V2 del Auto Micro (dos ESP) llega girando y flota.
// - Proyectos: el Auto Micro (vista del auto o de la placa) y el auto de Robótica II con
//   su brazo, que en la vista "Brazo" toma una pieza y la deja.
// Cada modelo aparece con un fundido cuando su sección llega al centro de la pantalla y
// se desvanece cuando se va. Se puede girar arrastrando o con los botones.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const reducido = matchMedia('(prefers-reduced-motion: reduce)');
const draco = new DRACOLoader().setDecoderPath('vendor/three/addons/libs/draco/gltf/');
const cargador = new GLTFLoader().setDRACOLoader(draco);

const limitar = (v, min = 0, max = 1) => Math.min(Math.max(v, min), max);
const suave = (t) => t * t * (3 - 2 * t);
const mezclar = (a, b, t) => a + (b - a) * t;
const EJE_Y = new THREE.Vector3(0, 1, 0);

// Cada archivo se descarga una sola vez aunque lo usen dos escenas
const archivos = new Map();
function cargar(url) {
  if (!archivos.has(url)) archivos.set(url, cargador.loadAsync(url));
  return archivos.get(url);
}

// Centra el modelo y lo escala para que su lado mayor mida `tamano`
function normalizar(objeto, tamano) {
  const grupo = new THREE.Group();
  grupo.add(objeto);
  objeto.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(objeto);
  const centro = caja.getCenter(new THREE.Vector3());
  const medida = caja.getSize(new THREE.Vector3());
  objeto.position.sub(centro);
  grupo.scale.setScalar(tamano / Math.max(medida.x, medida.y, medida.z));
  grupo.updateMatrixWorld(true);
  return grupo;
}

// Las piezas son los hijos del primer nodo que tiene más de uno
function piezasDe(raiz) {
  let nodo = raiz;
  while (nodo.children.length === 1) nodo = nodo.children[0];
  return nodo.children;
}

// Guarda en cada pieza desde dónde llega cuando el modelo está desarmado
function prepararDespiece(grupo, distancia, piezas = piezasDe(grupo.children[0])) {
  grupo.updateMatrixWorld(true);
  const centroModelo = new THREE.Box3().setFromObject(grupo).getCenter(new THREE.Vector3());
  piezas.forEach((pieza, i) => {
    const centro = new THREE.Box3().setFromObject(pieza).getCenter(new THREE.Vector3());
    const dir = centro.sub(centroModelo);
    if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0);
    dir.normalize().multiplyScalar(distancia).add(new THREE.Vector3(0, distancia * 0.5, 0));
    // Del espacio del mundo al del padre de la pieza
    const origen = pieza.getWorldPosition(new THREE.Vector3());
    const a = pieza.parent.worldToLocal(origen.clone());
    const b = pieza.parent.worldToLocal(origen.clone().add(dir));
    pieza.userData.final = pieza.position.clone();
    pieza.userData.desde = b.sub(a);
    pieza.userData.retraso = (i / piezas.length) * 0.45;
  });
  return piezas;
}

// Devuelve una función que funde la pieza respetando la transparencia propia de cada material
function fundible(objeto) {
  const materiales = [];
  objeto.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    for (const m of [o.material].flat()) {
      m.userData.base = { opacidad: m.transparent ? m.opacity : 1, transparente: m.transparent };
      materiales.push(m);
    }
  });
  let previa = 1;
  return (opacidad) => {
    if (Math.abs(opacidad - previa) < 0.002) return;
    const cruzo = (opacidad > 0.995) !== (previa > 0.995);
    previa = opacidad;
    for (const m of materiales) {
      const { opacidad: base, transparente } = m.userData.base;
      m.transparent = transparente || opacidad <= 0.995;
      m.opacity = base * opacidad;
      m.depthWrite = !m.transparent;
      if (cruzo) m.needsUpdate = true;
    }
    objeto.visible = opacidad > 0.01;
  };
}

// Sombra suave debajo del modelo: un círculo degradado, sin calcular sombras reales
function sombraDeContacto() {
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 128;
  const ctx = lienzo.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const malla = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(lienzo), transparent: true, depthWrite: false }),
  );
  malla.rotation.x = -Math.PI / 2;
  malla.renderOrder = -1;
  return malla;
}

// Ubica la sombra debajo del objeto (en el espacio del pivote, sin giro)
function apoyarSombra(sombra, objeto, margen = 1.4) {
  objeto.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(objeto);
  const medida = caja.getSize(new THREE.Vector3());
  const lado = Math.max(medida.x, medida.z) * margen;
  sombra.position.set(0, caja.min.y - 0.01, 0);
  sombra.scale.set(lado, lado, 1);
}

const visores = [];

class Visor {
  constructor(figura, { distancia = 5.2, alturaCamara = 1 } = {}) {
    this.figura = figura;
    this.canvas = figura.querySelector('canvas');
    this.distancia = distancia;
    this.alturaCamara = alturaCamara;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.5 : 2));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.escena = new THREE.Scene();

    // Luces de estudio: ambiente suave, luz principal cálida, contraluz fría y un toque del acento
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.escena.environmentIntensity = 0.7;
    const principal = new THREE.DirectionalLight(0xfff0e2, 2.6);
    principal.position.set(3.5, 5, 4);
    const contraluz = new THREE.DirectionalLight(0xa9c4ff, 2.2);
    contraluz.position.set(-4, 3, -4.5);
    const acento = new THREE.DirectionalLight(0xff7a3d, 1.1);
    acento.position.set(4.5, 0.6, -3);
    const relleno = new THREE.HemisphereLight(0xffffff, 0x1a120d, 0.45);
    this.escena.add(principal, contraluz, acento, relleno);

    this.camara = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
    this.pivote = new THREE.Group();
    this.sombra = sombraDeContacto();
    this.sombra.visible = false;
    this.escena.add(this.pivote, this.sombra);

    // Giro que agrega la persona (arrastrando o con botones)
    this.giro = { y: 0, x: 0, objetivoY: 0, objetivoX: 0, ultimaInteraccion: -1e9 };
    this.visible = false;
    this.opacidad = -1;
    this.fundido = 1; // para cambiar de modelo sin cortes

    this.escucharArrastre();
    this.escucharBotones();
    new ResizeObserver(() => this.ajustarTamano()).observe(this.canvas);
    new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      if (this.visible) this.iniciar();
    }).observe(figura);
    visores.push(this);
  }

  ajustarTamano() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camara.aspect = w / h;
    // En pantallas angostas se aleja la cámara para que el modelo entre a lo ancho
    const d = this.distancia / Math.min(1, Math.pow(this.camara.aspect, 0.85));
    this.camara.position.set(0, this.alturaCamara, d);
    this.camara.lookAt(0, 0, 0);
    this.camara.updateProjectionMatrix();
  }

  escucharArrastre() {
    let previo = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      previo = { x: e.clientX, y: e.clientY };
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!previo) return;
      this.giro.objetivoY += (e.clientX - previo.x) * 0.008;
      this.giro.objetivoX = limitar(this.giro.objetivoX + (e.clientY - previo.y) * 0.005, -0.6, 0.6);
      previo = { x: e.clientX, y: e.clientY };
      this.tocado();
    });
    const soltar = () => { previo = null; };
    this.canvas.addEventListener('pointerup', soltar);
    this.canvas.addEventListener('pointercancel', soltar);
  }

  escucharBotones() {
    this.figura.querySelectorAll('[data-girar]').forEach((b) => b.addEventListener('click', () => {
      this.giro.objetivoY += Number(b.dataset.girar) * (Math.PI / 4);
      this.tocado();
    }));
    this.figura.querySelector('[data-reiniciar]')?.addEventListener('click', () => {
      this.giro.objetivoY = 0;
      this.giro.objetivoX = 0;
      this.tocado();
    });
  }

  tocado() { this.giro.ultimaInteraccion = performance.now(); }

  // Si la persona tocó el modelo hace poco, no gira solo
  get quieto() {
    return reducido.matches || performance.now() - this.giro.ultimaInteraccion < 4000;
  }

  // 1 con la figura entera a la vista, 0 cuando casi no se ve. Se mide por cuánto de la figura
  // entra en la pantalla (no por la distancia al centro), así funciona igual si la figura va
  // arriba de la sección, como en el celular
  cercania() {
    const r = this.figura.getBoundingClientRect();
    const alto = Math.max(1, Math.min(r.height, innerHeight));
    const visible = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    return suave(limitar((visible / alto - 0.2) / 0.5));
  }

  iniciar() {
    if (this.corriendo) return;
    this.corriendo = true;
    let ultimo = performance.now();
    const cuadro = (ahora) => {
      if (!this.visible || document.hidden) { this.corriendo = false; return; }
      const dt = Math.min((ahora - ultimo) / 1000, 0.05);
      ultimo = ahora;
      const factor = reducido.matches ? 1 : 1 - Math.exp(-dt * 9);
      const g = this.giro;
      g.y = mezclar(g.y, g.objetivoY, factor);
      g.x = mezclar(g.x, g.objetivoX, factor);
      const cercania = this.cercania();
      this.actualizar?.(ahora, dt, cercania);
      const opacidad = Math.round(cercania * this.fundido * 1000) / 1000;
      if (opacidad !== this.opacidad) {
        this.canvas.style.opacity = opacidad;
        this.opacidad = opacidad;
      }
      if (opacidad > 0.01) this.renderer.render(this.escena, this.camara);
      requestAnimationFrame(cuadro);
    };
    requestAnimationFrame(cuadro);
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) visores.forEach((v) => v.visible && v.iniciar());
});

function mostrarError(figura) {
  const estado = figura.querySelector('.visor-estado');
  if (estado) estado.textContent = 'No se pudo mostrar el modelo 3D';
}

/* ---------- Armado pieza por pieza (auto de Robótica II y placa) ----------
   Estilo en borrador: los tiempos se ajustan acá. */
const ARMADO = {
  duracion: 1.9,     // segundos que tarda en armarse entero
  desarme: 0.9,      // segundos que tarda en desarmarse al irse de la sección
  tramo: 0.55,       // parte del armado que dura el viaje de cada pieza
  fundido: 0.45,     // parte del viaje de cada pieza en la que aparece (o se va)
  verAlArmar: 0.6,   // cuánto tiene que verse la figura para que empiece a armarse
  verAlDesarmar: 0.4 // por debajo de esto se desarma
};

// Avance del armado por tiempo: sube con la figura a la vista y baja al irse
function relojDeArmado() {
  let armado = reducido.matches ? 1 : 0;
  return (dt, cercania) => {
    if (reducido.matches) armado = 1;
    else if (cercania > ARMADO.verAlArmar) armado = Math.min(1, armado + dt / ARMADO.duracion);
    else if (cercania < ARMADO.verAlDesarmar) armado = Math.max(0, armado - dt / ARMADO.desarme);
    // Ya fuera de la vista (el visor deja de dibujar) queda desarmada para la próxima vez
    if (cercania < 0.01) armado = 0;
    return armado;
  };
}

// Mueve cada pieza y la funde: aparece al empezar su viaje y desaparece al desarmarse
function armarConFundido(piezas, avance) {
  for (const pieza of piezas) {
    const d = pieza.userData;
    const lineal = limitar((avance - d.retraso) / ARMADO.tramo);
    const t = salida(lineal);
    pieza.position.copy(d.final).addScaledVector(d.desde, 1 - t);
    if (d.giroDesde) pieza.quaternion.slerpQuaternions(d.giroDesde, d.giroFinal, t);
    d.fundir ??= fundible(pieza);
    d.fundir(suave(limitar(lineal / ARMADO.fundido)));
  }
}

const salida = (t) => 1 - Math.pow(1 - t, 3);

/* ---------- 3D: auto de Robótica II ---------- */
async function escenaRobotica(figura) {
  const visor = new Visor(figura, { distancia: 6.2, alturaCamara: 1.6 });
  const gltf = await cargar('modelos/robotica2-auto.glb');
  const modelo = normalizar(gltf.scene, 2.7);
  apoyarSombra(visor.sombra, modelo, 1.2);
  const piezas = prepararDespiece(modelo, 2.2);
  visor.pivote.add(modelo);
  visor.sombra.visible = true;
  figura.classList.add('cargado');
  let giroSolo = 0;
  const reloj = relojDeArmado();

  visor.actualizar = (ahora, dt, cercania) => {
    // Se arma con el mismo tiempo que la placa, cuando el auto queda a la vista
    const avance = reloj(dt, cercania);
    armarConFundido(piezas, avance);
    if (!visor.quieto && avance > 0.98) giroSolo += dt * 0.18;
    visor.pivote.rotation.set(visor.giro.x + 0.12, -0.7 + giroSolo + visor.giro.y + (1 - salida(avance)) * 0.6, 0);
    visor.sombra.material.opacity = suave(avance);
  };
}

/* ---------- Electrónica: placa V2 del Auto Micro, sola ---------- */
// Número entre 0 y 1 que siempre da lo mismo para la misma pieza (así el armado no cambia en cada visita)
const azar = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// Cada componente cae derecho desde arriba hasta su lugar, con un leve giro; el orden se mezcla
// (siempre igual para la misma pieza) para que no se lea como una ola
function prepararCaida(grupo, piezas, altura) {
  grupo.updateMatrixWorld(true);
  piezas.forEach((pieza, i) => {
    const dir = new THREE.Vector3(0, altura * (0.8 + azar(i + 13) * 0.4), 0);
    const origen = pieza.getWorldPosition(new THREE.Vector3());
    const a = pieza.parent.worldToLocal(origen.clone());
    const b = pieza.parent.worldToLocal(origen.clone().add(dir));
    pieza.userData.final = pieza.position.clone();
    pieza.userData.desde = b.sub(a);
    pieza.userData.giroFinal = pieza.quaternion.clone();
    pieza.userData.giroDesde = pieza.quaternion.clone().multiply(
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (azar(i + 29) - 0.5) * 1.2));
    pieza.userData.retraso = azar(i + 43) * (1 - ARMADO.tramo);
  });
  return piezas;
}

// Los colores vienen del USDZ en sRGB pero se leían como lineales: quedaban lavados y muy brillantes.
// Se pasan a lineal, se les baja un poco la saturación y el brillo, y la placa va en verde de máscara.
function corregirMateriales(modelo) {
  const hsl = {};
  modelo.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [o.material].flat()) {
      if (m.userData.corregido) continue;
      m.userData.corregido = true;
      if (m.color) {
        m.color.convertSRGBToLinear();
        m.color.getHSL(hsl);
        m.color.setHSL(hsl.h, hsl.s * 0.82, hsl.l);
      }
      if ('roughness' in m) m.roughness = Math.max(m.roughness ?? 0.5, 0.55);
      if ('envMapIntensity' in m) m.envMapIntensity = 0.75;
    }
  });
  const pcb = modelo.getObjectByName('PCB');
  pcb?.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    o.material.color.set(0x1b4d36);
    o.material.roughness = 0.5;
  });
}

async function escenaPlaca(figura) {
  const visor = new Visor(figura, { distancia: 5, alturaCamara: 1.2 });
  const gltf = await cargar('modelos/placa-v2-despiece.glb');
  const modelo = normalizar(gltf.scene, 2.6);
  corregirMateriales(modelo);
  const componentes = [];
  modelo.traverse((o) => { if (o.name.startsWith('Pieza_')) componentes.push(o); });
  const piezas = prepararCaida(modelo, componentes, 1.1);
  visor.pivote.add(modelo);
  figura.classList.add('cargado');
  let giroSolo = 0;

  // El armado corre por tiempo cuando la placa queda entera a la vista; al irse se desarma
  const reloj = relojDeArmado();
  visor.actualizar = (ahora, dt, cercania) => {
    const armado = reloj(dt, cercania);
    armarConFundido(piezas, armado);
    if (!visor.quieto && armado > 0.98) giroSolo += dt * 0.2;
    visor.pivote.scale.setScalar(mezclar(0.88, 1, cercania));
    // Mientras se arma, la placa gira un poco
    visor.pivote.rotation.set(0.5 + visor.giro.x, -0.5 + giroSolo + visor.giro.y + (1 - cercania) * 0.8 + (1 - salida(armado)) * 0.6, 0);
  };
}

/* ---------- Proyectos ---------- */
// Auto Micro: en la vista "Placa" el resto del auto se aparta y la cámara se acerca a la placa
async function modeloAutoMicro() {
  const gltf = await cargar('modelos/auto-micro-v2.glb');
  const raiz = gltf.scene.clone(true);
  const grupo = normalizar(raiz, 2.4);
  const placa = raiz.getObjectByName('Placa');
  const piezas = prepararDespiece(grupo, 1.6, [...raiz.children]);
  const otras = piezas.filter((p) => p !== placa).map((p) => ({ pieza: p, fundir: fundible(p) }));
  const envoltura = new THREE.Group();
  envoltura.add(grupo);
  envoltura.updateMatrixWorld(true);
  const cajaPlaca = new THREE.Box3().setFromObject(placa);
  const centroPlaca = cajaPlaca.getCenter(new THREE.Vector3());
  const medidaPlaca = cajaPlaca.getSize(new THREE.Vector3());
  const zoom = 2.2 / Math.max(medidaPlaca.x, medidaPlaca.z);
  let t = 0;
  return {
    objeto: envoltura,
    distancia: 5,
    altura: 1.3,
    actualizar(vista, dt) {
      const meta = vista === 'placa' ? 1 : 0;
      t = reducido.matches ? meta : mezclar(t, meta, 1 - Math.exp(-dt * 4));
      const e = suave(t);
      for (const { pieza, fundir } of otras) {
        pieza.position.copy(pieza.userData.final).addScaledVector(pieza.userData.desde, e * 0.8);
        fundir(1 - e);
      }
      grupo.position.copy(centroPlaca).multiplyScalar(-e);
      envoltura.scale.setScalar(mezclar(1, zoom, e));
      return { inclinar: mezclar(0.12, 0.6, e), sombra: 1 - e };
    },
  };
}

// Robótica II: en la vista "Brazo" la cámara se acerca y el brazo toma la pieza y la deja
async function modeloRobotica() {
  const gltf = await cargar('modelos/robotica2-brazo.glb');
  const raiz = gltf.scene.clone(true);
  const grupo = normalizar(raiz, 2.5);
  const articulaciones = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'].map((n) => raiz.getObjectByName(n));
  const reposo = articulaciones.map((j) => j.quaternion.clone());
  const pinzas = ['G1', 'G2'].map((n) => {
    const g = raiz.getObjectByName(n);
    const hacia = g.position.clone().setY(0).normalize().negate();
    return { g, base: g.position.clone(), hacia };
  });
  const envoltura = new THREE.Group();
  envoltura.add(grupo);
  envoltura.updateMatrixWorld(true);
  const cajaBrazo = new THREE.Box3().setFromObject(articulaciones[0]);
  const centroBrazo = cajaBrazo.getCenter(new THREE.Vector3());
  const zoom = Math.max(1, 1.9 / cajaBrazo.getSize(new THREE.Vector3()).length());

  // Poses del ciclo (desvíos desde la pose de reposo, en radianes) y cierre de la pinza
  const poses = [
    [0, 0, 0, 0, 0, 0, 0],
    [0.55, 0.35, 0.3, 0, 0.35, 0, 0],
    [0.55, 0.35, 0.3, 0, 0.35, 0, 1],
    [0.55, 0.05, 0.1, 0, 0.2, 0, 1],
    [-0.55, 0.05, 0.1, 0.3, 0.2, 0.7, 1],
    [-0.55, 0.35, 0.3, 0.3, 0.35, 0.7, 1],
    [-0.55, 0.35, 0.3, 0.3, 0.35, 0.7, 0],
    [-0.55, 0.05, 0.1, 0.3, 0.2, 0.7, 0],
  ];
  const tramo = 1.1;
  const q = new THREE.Quaternion();
  let reloj = 0;
  let t = 0;

  return {
    objeto: envoltura,
    distancia: 5.4,
    altura: 1.4,
    actualizar(vista, dt) {
      const meta = vista === 'brazo' ? 1 : 0;
      t = reducido.matches ? meta : mezclar(t, meta, 1 - Math.exp(-dt * 3.5));
      const e = suave(t);
      if (!reducido.matches) reloj += dt * e;
      // Pose actual del ciclo, con transiciones suaves entre poses
      const total = poses.length * tramo;
      const fase = (reloj % total) / tramo;
      const a = poses[Math.floor(fase)];
      const b = poses[(Math.floor(fase) + 1) % poses.length];
      const k = suave(fase % 1);
      articulaciones.forEach((j, i) => {
        const angulo = mezclar(a[i], b[i], k) * e;
        j.quaternion.copy(reposo[i]).multiply(q.setFromAxisAngle(EJE_Y, angulo));
      });
      const cierre = mezclar(a[6], b[6], k) * e;
      for (const p of pinzas) p.g.position.copy(p.base).addScaledVector(p.hacia, cierre * 0.011);
      grupo.position.copy(centroBrazo).multiplyScalar(-e);
      envoltura.scale.setScalar(mezclar(1, zoom, e));
      return { inclinar: mezclar(0.15, 0.3, e), sombra: 1 - e * 0.6 };
    },
  };
}

async function escenaProyectos(figura) {
  const visor = new Visor(figura, { distancia: 5, alturaCamara: 1.3 });
  const fabricas = { automicro: modeloAutoMicro, robotica2: modeloRobotica };
  const cache = new Map();
  let actual = null;
  let pedido = null;
  let giroSolo = 0;

  function pedir(id) {
    if (!cache.has(id)) {
      cache.set(id, fabricas[id]().catch((e) => { console.error(e); mostrarError(figura); return null; }));
    }
    return cache.get(id);
  }

  visor.actualizar = (ahora, dt) => {
    const id = figura.dataset.proyecto;
    const es3d = figura.dataset.tipo === '3d' && id in fabricas;

    // Cambio de proyecto: se funde, se reemplaza el modelo y vuelve a aparecer
    if (es3d && actual?.id !== id && pedido !== id) {
      pedido = id;
      figura.classList.remove('cargado');
      pedir(id).then((m) => {
        if (pedido !== id || !m) return;
        visor.pivote.clear();
        visor.pivote.rotation.set(0, 0, 0);
        m.actualizar('', 1);
        apoyarSombra(visor.sombra, m.objeto, 1.3);
        visor.pivote.add(m.objeto);
        visor.distancia = m.distancia;
        visor.alturaCamara = m.altura;
        visor.ajustarTamano();
        visor.fundido = 0;
        visor.sombra.visible = true;
        actual = { id, m };
        pedido = null;
        figura.classList.add('cargado');
      });
    }
    const listo = es3d && actual?.id === id;
    visor.fundido = reducido.matches ? Number(listo) : mezclar(visor.fundido, Number(listo), 1 - Math.exp(-dt * 8));
    if (!actual) return;

    const { inclinar, sombra } = actual.m.actualizar(figura.dataset.vista, dt);
    if (!visor.quieto) giroSolo += dt * 0.2;
    visor.pivote.rotation.set(inclinar + visor.giro.x, -0.6 + giroSolo + visor.giro.y, 0);
    visor.sombra.material.opacity = sombra;
  };
}

/* ---------- Páginas web: objeto 3D del laboratorio ----------
   Una forma por estilo, del color de acento del estilo y el tema elegidos.
   Al cambiar de estilo, la forma vieja se achica girando y entra la nueva. */
function formasDelLab() {
  const fisico = (extra = {}) => new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.05, clearcoat: 0.6, clearcoatRoughness: 0.25, ...extra });
  const minimal = new THREE.Mesh(new THREE.SphereGeometry(0.95, 64, 48), fisico({ roughness: 0.55, clearcoat: 0.2 }));

  const audaz = new THREE.Mesh(new THREE.TorusKnotGeometry(0.62, 0.24, 200, 28), fisico({ roughness: 0.25 }));

  const inmersiva = new THREE.Group();
  const nucleo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.82, 0), fisico({ flatShading: true, emissiveIntensity: 0.55, roughness: 0.2 }));
  const red = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 1), new THREE.MeshBasicMaterial({ wireframe: true, transparent: true, opacity: 0.35 }));
  inmersiva.add(nucleo, red);
  inmersiva.userData.girar = (dt) => { red.rotation.y -= dt * 0.35; red.rotation.x += dt * 0.15; };

  // Editorial: tres hojas apiladas y abiertas en abanico
  const editorial = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const hoja = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.6, 0.04), fisico({ roughness: 0.8, clearcoat: 0 }));
    hoja.position.set((i - 1) * 0.22, (1 - i) * 0.06, (i - 1) * 0.18);
    hoja.rotation.set(-0.15, 0.35 - i * 0.28, (i - 1) * 0.12);
    editorial.add(hoja);
  }
  return { minimal, audaz, inmersiva, editorial };
}

async function escenaLab(figura) {
  const lab = figura.closest('.lab');
  const visor = new Visor(figura, { distancia: 7, alturaCamara: 0.6 });
  const formas = formasDelLab();
  for (const f of Object.values(formas)) { f.visible = false; visor.pivote.add(f); }

  const elegido = () => lab.querySelector('[name="estilo"]:checked')?.value ?? 'minimal';
  const con3D = () => Boolean(lab.querySelector('[value="tres"]:checked'));
  const color = new THREE.Color();
  const destino = new THREE.Color();
  const leerColor = () => destino.setStyle(getComputedStyle(lab).getPropertyValue('--l-acento').trim() || '#ff6a3d', THREE.SRGBColorSpace);
  leerColor();
  color.copy(destino);
  // Las variables cambian recién cuando se aplica el CSS: se lee en el cuadro siguiente
  lab.addEventListener('change', () => requestAnimationFrame(leerColor));

  let actual = formas[elegido()];
  actual.visible = true;
  let saliente = null;
  let cambio = 1;        // 0 → 1 mientras entra la forma nueva
  let tamano = 0;        // aparece o se va con el efecto 3D
  let giroSolo = 0;
  figura.classList.add('cargado');

  visor.actualizar = (ahora, dt) => {
    const nueva = formas[elegido()];
    if (nueva !== actual) {
      saliente = actual;
      actual = nueva;
      actual.visible = true;
      cambio = reducido.matches ? 1 : 0;
    }
    cambio = Math.min(1, cambio + dt / 0.7);
    tamano = reducido.matches ? Number(con3D()) : mezclar(tamano, Number(con3D()), 1 - Math.exp(-dt * 7));

    color.lerp(destino, 1 - Math.exp(-dt * 6));
    for (const f of [actual, saliente]) {
      f?.traverse((o) => {
        if (!o.material) return;
        o.material.color.copy(color);
        if ('emissive' in o.material) o.material.emissive.copy(color).multiplyScalar(o.material.emissiveIntensity > 0.3 ? 0.6 : 0);
      });
    }

    // La forma que se va se achica girando; la nueva crece con un pequeño rebote
    const entra = cambio < 1 ? 1 - Math.pow(1 - cambio, 3) * Math.cos(cambio * Math.PI * 1.5) : 1;
    actual.scale.setScalar(Math.max(0.001, entra * tamano));
    actual.rotation.y = (1 - cambio) * -2.4;
    if (saliente) {
      const sale = Math.max(0, 1 - cambio * 2.2);
      saliente.scale.setScalar(Math.max(0.001, sale * tamano));
      saliente.rotation.y += dt * 6;
      if (sale <= 0) { saliente.visible = false; saliente.rotation.y = 0; saliente = null; }
    }
    actual.userData.girar?.(dt);
    visor.pivote.visible = tamano > 0.01;

    if (!visor.quieto) giroSolo += dt * 0.45;
    visor.pivote.rotation.set(0.25 + visor.giro.x, giroSolo + visor.giro.y, 0);
  };
}

/* ---------- Perfil: objetos que flotan detrás del selector ----------
   Programador: ventanas, signos de código y anillos. Ingeniería: engranajes, tuercas,
   tornillos y chips. Al cambiar de perfil, los de un grupo se achican girando y entran los
   del otro, uno tras otro. Quedan a los costados para no tapar el texto. */
function engranaje(dientes = 10, radio = 0.5, alto = 0.1) {
  const forma = new THREE.Shape();
  const interior = radio * 0.82;
  for (let i = 0; i < dientes * 4; i++) {
    const a = (i / (dientes * 4)) * Math.PI * 2;
    const r = i % 4 < 2 ? radio : interior;
    forma[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const agujero = new THREE.Path().absarc(0, 0, radio * 0.3, 0, Math.PI * 2, true);
  forma.holes.push(agujero);
  return new THREE.ExtrudeGeometry(forma, { depth: alto * 2, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 6 }).center();
}
function tuerca(radio = 0.32) {
  const forma = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    forma[i ? 'lineTo' : 'moveTo'](Math.cos(a) * radio, Math.sin(a) * radio);
  }
  forma.holes.push(new THREE.Path().absarc(0, 0, radio * 0.5, 0, Math.PI * 2, true));
  return new THREE.ExtrudeGeometry(forma, { depth: radio * 0.6, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 16 }).center();
}

function formasDelPerfil() {
  const material = (extra = {}) => new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.1, clearcoat: 0.7, clearcoatRoughness: 0.2, ...extra });
  const pieza = (geometria, extra) => new THREE.Mesh(geometria, material(extra));

  // Programador
  const ventana = () => {
    const g = new THREE.Group();
    g.add(pieza(new THREE.BoxGeometry(1.1, 0.78, 0.06)));
    const barra = pieza(new THREE.BoxGeometry(1.1, 0.12, 0.1), { roughness: 0.6 });
    barra.position.y = 0.33;
    g.add(barra);
    for (let i = 0; i < 3; i++) {
      const linea = pieza(new THREE.BoxGeometry(0.5 - i * 0.12, 0.05, 0.1), { roughness: 0.6 });
      linea.position.set(-0.22 + i * 0.06, 0.12 - i * 0.14, 0.03);
      g.add(linea);
    }
    return g;
  };
  const signo = (lado) => {
    const g = new THREE.Group();
    for (const s of [1, -1]) {
      const brazo = pieza(new THREE.BoxGeometry(0.42, 0.1, 0.1));
      brazo.position.set(lado * 0.12, s * 0.14, 0);
      brazo.rotation.z = lado * s * 0.75;
      g.add(brazo);
    }
    return g;
  };
  const barra = () => { const m = pieza(new THREE.BoxGeometry(0.1, 0.7, 0.1)); m.rotation.z = -0.35; return m; };
  const prog = [
    ventana(), signo(-1), signo(1), barra(),
    pieza(new THREE.TorusGeometry(0.32, 0.08, 20, 48)),
    pieza(new THREE.BoxGeometry(0.46, 0.46, 0.46)),
    ventana(), pieza(new THREE.IcosahedronGeometry(0.32, 0), { flatShading: true }),
  ];

  // Ingeniería
  const tornillo = () => {
    const g = new THREE.Group();
    const cabeza = pieza(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 6));
    cabeza.position.y = 0.3;
    const vastago = pieza(new THREE.CylinderGeometry(0.09, 0.09, 0.62, 20), { metalness: 0.5 });
    g.add(cabeza, vastago);
    return g;
  };
  const chip = () => {
    const g = new THREE.Group();
    g.add(pieza(new THREE.BoxGeometry(0.7, 0.7, 0.12), { roughness: 0.5 }));
    for (let i = 0; i < 4; i++) {
      for (const s of [1, -1]) {
        const pata = pieza(new THREE.BoxGeometry(0.16, 0.06, 0.04), { metalness: 0.6 });
        pata.position.set(s * 0.43, -0.24 + i * 0.16, 0);
        const otra = pata.clone();
        otra.rotation.z = Math.PI / 2;
        otra.position.set(-0.24 + i * 0.16, s * 0.43, 0);
        g.add(pata, otra);
      }
    }
    return g;
  };
  const ing = [
    pieza(engranaje(12, 0.55)), pieza(tuerca()), tornillo(), chip(),
    pieza(engranaje(8, 0.36)), pieza(tuerca(0.24)), tornillo(), pieza(engranaje(16, 0.7, 0.08)),
  ];
  return { prog, ing };
}

// Dónde va cada objeto, en fracciones de la pantalla (-1 a 1). Los del centro van lejos y arriba o abajo.
const LUGARES = [
  [-0.82, 0.55, -0.5], [0.8, 0.62, -1], [-0.66, -0.5, 0], [0.86, -0.42, -0.4],
  [-0.94, 0.02, -1.6], [0.6, 0.05, -2.2], [-0.32, 0.82, -2.4], [0.36, -0.86, -1.8],
];

async function escenaPerfil(figura) {
  const seccion = figura.closest('.perfil');
  const visor = new Visor(figura, { distancia: 11, alturaCamara: 0 });
  // Es un fondo: menos resolución alcanza y ahorra trabajo
  visor.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const formas = formasDelPerfil();
  const todos = [];
  for (const [perfil, lista] of Object.entries(formas)) {
    lista.forEach((objeto, i) => {
      const [u, v, z] = LUGARES[i % LUGARES.length];
      objeto.userData = { perfil, u, v, z, fase: azar(i + (perfil === 'ing' ? 40 : 0)) * Math.PI * 2, escala: 0, retraso: i * 0.06, eje: new THREE.Vector3(azar(i * 3 + 1) - 0.5, azar(i * 7 + 2) - 0.5, 0.3).normalize() };
      objeto.rotation.set(azar(i + 5) * 3, azar(i + 9) * 3, 0);
      objeto.scale.setScalar(0.001);
      visor.pivote.add(objeto);
      todos.push(objeto);
    });
  }

  const elegido = () => seccion.querySelector('[name="perfil"]:checked')?.value ?? 'prog';
  const color = new THREE.Color();
  const destino = new THREE.Color();
  const leerColor = () => destino.setStyle(getComputedStyle(seccion).getPropertyValue('--perfil-color').trim() || '#ff7a3d', THREE.SRGBColorSpace);
  leerColor();
  color.copy(destino);
  // El color del CSS cambia con una transición: se lee cuando termina
  seccion.addEventListener('transitionend', (e) => { if (e.target === seccion) leerColor(); });

  let perfil = elegido();
  let desdeCambio = 0;
  figura.classList.add('cargado');

  visor.actualizar = (ahora, dt) => {
    const nuevo = elegido();
    if (nuevo !== perfil) { perfil = nuevo; desdeCambio = 0; }
    desdeCambio += dt;
    color.lerp(destino, reducido.matches ? 1 : 1 - Math.exp(-dt * 4));

    // Tamaño de la pantalla a la distancia de la cámara, para ubicar los objetos en sus costados
    const alto = 2 * Math.tan(THREE.MathUtils.degToRad(visor.camara.fov / 2)) * visor.camara.position.z;
    const ancho = alto * visor.camara.aspect;
    const angosta = visor.camara.aspect < 1;
    const t = ahora / 1000;

    for (const o of todos) {
      const d = o.userData;
      const entra = d.perfil === perfil;
      const objetivo = entra && desdeCambio > (entra ? 0.25 + d.retraso : 0) ? 1 : 0;
      d.escala = reducido.matches ? objetivo : mezclar(d.escala, objetivo, 1 - Math.exp(-dt * (objetivo ? 5 : 9)));
      o.visible = d.escala > 0.01;
      if (!o.visible) continue;
      const lejos = 1 - d.z / 6;
      // En el celular los objetos van arriba y abajo del texto, no a los costados
      const x = (angosta ? d.u * 0.8 : d.u) * (ancho / 2) * lejos;
      const y = (angosta ? Math.sign(d.v || 1) * (0.62 + Math.abs(d.v) * 0.3) : d.v) * (alto / 2) * lejos;
      const flota = reducido.matches ? 0 : Math.sin(t * 0.6 + d.fase) * 0.12;
      o.position.set(x, y + flota, d.z);
      o.scale.setScalar(d.escala * (angosta ? 0.75 : 1));
      if (!reducido.matches) {
        o.rotateOnAxis(d.eje, dt * (0.25 + (1 - d.escala) * 6));
      }
      o.traverse((m) => m.material?.color.copy(color));
    }
    visor.pivote.rotation.set(visor.giro.x * 0.2, visor.giro.y * 0.2, 0);
  };
}

const escenas = { robotica2: escenaRobotica, placa: escenaPlaca, proyectos: escenaProyectos, lab: escenaLab, perfil: escenaPerfil };
// Cada escena se arma cuando su figura está por verse: una sección oculta por el perfil
// (display: none) nunca se cruza con la pantalla, así que sus modelos no se descargan
const arrancar = new IntersectionObserver((entradas) => {
  for (const entrada of entradas) {
    if (!entrada.isIntersecting) continue;
    const figura = entrada.target;
    arrancar.unobserve(figura);
    escenas[figura.dataset.escena]?.(figura).catch((e) => {
      console.error(e);
      mostrarError(figura);
    });
  }
}, { rootMargin: '100% 0px' });
document.querySelectorAll('[data-escena]').forEach((figura) => arrancar.observe(figura));
