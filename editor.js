// ===== Editor de niveles =====

const spawn = { x: 1.5, y: 1.5, angulo: 0 };
const mapaPrueba = mapa.map(fila => fila.slice());
const paredesPrueba = paredesLibres.map(p => p.slice());

let herramienta = "pared";
let grosor = 0.2;
const SNAP = 0.25;
const vista = { x: 20, y: 20, zoom: 22 };
const ED_BARRA = 48;

let panelAbierto = false;
let aviso = "";
let avisoHasta = 0;
const historial = [];
const punteros = new Map();
let gesto = null;
let toque = null;
let trazo = null;
let pintando = null;
let botonDown = null;
let edPrimera = true;
let edEntroEn = 0;

const edBotones = [
  { id: "pared", texto: "Pared" },
  { id: "bloque", texto: "Bloque" },
  { id: "borrar", texto: "Borrar" },
  { id: "inicio", texto: "Inicio" },
  { id: "deshacer", texto: "Deshacer" },
  { id: "archivo", texto: "Archivo" },
  { id: "probar", texto: "Probar" }
];
const edPanel = ["Exportar", "Importar archivo", "Pegar texto", "Nuevo vacío", "Nivel de prueba", "Cerrar"];
const edAyudas = {
  pared: "Arrastra para trazar una pared · 2 dedos: mover y zoom",
  bloque: "Toca o arrastra para poner y quitar bloques",
  borrar: "Toca una pared o un bloque para borrarlo",
  inicio: "Toca para colocar el inicio · toca el marcador para girarlo"
};

const r2 = v => Math.round(v * 100) / 100;
const snap = v => Math.max(0, Math.min(Math.max(mapa[0].length, mapa.length), Math.round(v / SNAP) * SNAP));
function avisar(texto) {
  aviso = texto;
  avisoHasta = performance.now() + 2600;
}

function edAreaAlto() {
  return c.height - ED_BARRA;
}

function aPantalla(wx, wy) {
  return [(wx - vista.x) * vista.zoom + c.width / 2,
          (wy - vista.y) * vista.zoom + edAreaAlto() / 2];
}

function aMundo(sx, sy) {
  return [(sx - c.width / 2) / vista.zoom + vista.x,
          (sy - edAreaAlto() / 2) / vista.zoom + vista.y];
}
const capa = document.createElement("canvas");
let capaSucia = true;
let capaPx = 16;

function reconstruirCapa() {
  const cols = mapa[0].length;
  const filas = mapa.length;
  capaPx = Math.max(6, Math.min(32, Math.floor(2048 / Math.max(cols, filas))));
  capa.width = cols * capaPx;
  capa.height = filas * capaPx;
  const t = capa.getContext("2d");
  t.fillStyle = "#1e252d";
  t.fillRect(0, 0, capa.width, capa.height);

  t.fillStyle = "#b8b8b8";
  t.beginPath();
  for (let f = 0; f < filas; f++) {
    for (let col = 0; col < cols; col++) {
      if (mapa[f][col] === 1) t.rect(col * capaPx, f * capaPx, capaPx, capaPx);
    }
  }
  t.fill();

  t.strokeStyle = "rgba(255,255,255,0.07)";
  t.lineWidth = 1;
  t.beginPath();
  for (let col = 0; col <= cols; col++) {
    t.moveTo(col * capaPx + 0.5, 0);
    t.lineTo(col * capaPx + 0.5, capa.height);
  }
  for (let f = 0; f <= filas; f++) {
    t.moveTo(0, f * capaPx + 0.5);
    t.lineTo(capa.width, f * capaPx + 0.5);
  }
  t.stroke();

  t.fillStyle = "#78c8ff";
  t.strokeStyle = "#78c8ff";
  for (const w of paredesLibres) {
    const q = esquinas(w[0], w[1], w[2], w[3], w[4]);
    t.beginPath();
    t.moveTo(q[0][0] * capaPx, q[0][1] * capaPx);
    for (let i = 1; i < 4; i++) t.lineTo(q[i][0] * capaPx, q[i][1] * capaPx);
    t.closePath();
    t.fill();
    t.stroke();
  }
  capaSucia = false;
}

// ----- El nivel como datos -----

function nivelAObjeto() {
  return {
    version: 1,
    mapa: mapa.map(fila => fila.join("")),
    paredes: paredesLibres.map(p => p.slice()),
    inicio: [spawn.x, spawn.y, spawn.angulo]
  };
}

function validarNivel(n) {
  if (!n || typeof n !== "object") return "formato incorrecto";
  if (!Array.isArray(n.mapa) || n.mapa.length < 5 || n.mapa.length > 100) {
    return "el mapa debe tener entre 5 y 100 filas";
  }
  if (typeof n.mapa[0] !== "string") return "filas del mapa incorrectas";
  const cols = n.mapa[0].length;
  if (cols < 5 || cols > 100) return "el mapa debe tener entre 5 y 100 columnas";
  for (const fila of n.mapa) {
    if (typeof fila !== "string" || fila.length !== cols || !/^[01]+$/.test(fila)) {
      return "filas del mapa incorrectas";
    }
  }
  if (n.paredes !== undefined) {
    if (!Array.isArray(n.paredes) || n.paredes.length > 2000) return "lista de paredes incorrecta";
    for (const p of n.paredes) {
      if (!Array.isArray(p) || p.length !== 5 || !p.every(v => Number.isFinite(v))) {
        return "pared incorrecta";
      }
      if (Math.hypot(p[2] - p[0], p[3] - p[1]) < 0.05) return "pared demasiado corta";
      if (p[4] < 0.02 || p[4] > 2) return "grosor fuera de rango";
    }
  }
  if (n.inicio !== undefined) {
    if (!Array.isArray(n.inicio) || n.inicio.length !== 3 ||
        !n.inicio.every(v => Number.isFinite(v))) {
      return "inicio incorrecto";
    }
  }
  return null;
}

function aplicarNivel(n) {
  mapa.length = 0;
  for (const fila of n.mapa) mapa.push(fila.split("").map(Number));

  paredesLibres.length = 0;
  for (const p of (n.paredes || [])) paredesLibres.push(p.slice());
  const i = n.inicio || [1.5, 1.5, 0];
  spawn.x = i[0];
  spawn.y = i[1];
  spawn.angulo = i[2];
  reconstruir();
}

function reconstruir() {
  capaSucia = true;
  construirSegmentos();
  construirMinimapa();
}

function guardarNivel() {
  try {
    localStorage.setItem("nivel", JSON.stringify(nivelAObjeto()));
  } catch (e) {}
}

function cargarNivelGuardado() {
  try {
    const texto = localStorage.getItem("nivel");
    if (!texto) return;
    const n = JSON.parse(texto);
    if (!validarNivel(n)) aplicarNivel(n);
  } catch (e) {}
}

function inicioValido() {
  const f = Math.floor(spawn.y);
  const col = Math.floor(spawn.x);
  return f >= 0 && col >= 0 && f < mapa.length && col < mapa[0].length && mapa[f][col] === 0;
}

function colocarJugador() {
  jugador.x = spawn.x;
  jugador.y = spawn.y;
  jugador.angulo = spawn.angulo;
}

function probar() {
  if (!inicioValido()) {
    avisar("El inicio está dentro de una pared");
    return;
  }
  irA("juego");
}

// ----- Deshacer -----

function guardarHistorial() {
  historial.push(JSON.stringify(nivelAObjeto()));
  if (historial.length > 40) historial.shift();
}

function deshacer() {
  if (historial.length === 0) {
    avisar("No hay nada que deshacer");
    return;
  }
  aplicarNivel(JSON.parse(historial.pop()));
  guardarNivel();
  avisar("Deshecho");
}

function cambioHecho() {
  reconstruir();
  guardarNivel();
  if (!inicioValido()) avisar("Ojo: el inicio está dentro de una pared");
}

// ----- Herramientas -----

function celdaEditable(f, col) {
    return f >= 0 && col >= 0 && f < mapa.length && col < mapa[0].length;
}

function ponerCelda(f, col, valor) {
    if (celdaEditable(f, col)) {
    mapa[f][col] = valor;
    capaSucia = true;
    }
}

function borrarEn(wx, wy) {
  const tol = 10 / vista.zoom;
  for (let i = paredesLibres.length - 1; i >= 0; i--) {
    const p = paredesLibres[i];
    const largo = Math.hypot(p[2] - p[0], p[3] - p[1]);
    const ux = (p[2] - p[0]) / largo;
    const uy = (p[3] - p[1]) / largo;
    const rx = wx - p[0];
    const ry = wy - p[1];
    const t = rx * ux + ry * uy;
    const d = Math.abs(ux * ry - uy * rx);
    if (t >= -tol && t <= largo + tol && d <= p[4] / 2 + tol) {
      guardarHistorial();
      paredesLibres.splice(i, 1);
      cambioHecho();
      return;
    }
  }
  const f = Math.floor(wy);
  const col = Math.floor(wx);
    if (celdaEditable(f, col) && mapa[f][col] > 0) {
    guardarHistorial();
    mapa[f][col] = 0;
    cambioHecho();
  }
}

function ponerInicio(wx, wy) {
  guardarHistorial();
  if (Math.hypot(wx - spawn.x, wy - spawn.y) < 0.6) {
    spawn.angulo = (spawn.angulo + Math.PI / 2) % (Math.PI * 2);
  } else {
    spawn.x = Math.floor(wx) + 0.5;
    spawn.y = Math.floor(wy) + 0.5;
  }
  cambioHecho();
}

function empezarHerramienta(x, y) {
  const m = aMundo(x, y);
  toque = { x: x, y: y, movido: false };
  if (herramienta === "pared") {
    const sx = snap(m[0]);
    const sy = snap(m[1]);
    trazo = { x1: sx, y1: sy, x2: sx, y2: sy };
  }
}

function moverHerramienta(x, y) {
  if (!toque) return;
  if (!toque.movido && Math.hypot(x - toque.x, y - toque.y) > 8) toque.movido = true;
  const m = aMundo(x, y);
  if (herramienta === "pared" && trazo) {
    trazo.x2 = snap(m[0]);
    trazo.y2 = snap(m[1]);
  } else if (herramienta === "bloque" && toque.movido) {
    const f = Math.floor(m[1]);
    const col = Math.floor(m[0]);
    if (pintando === null) {
      if (!celdaEditable(f, col)) return;
      guardarHistorial();
      pintando = mapa[f][col] === bloqueActual ? 0 : bloqueActual;
    }
    ponerCelda(f, col, pintando);
  }
}

function terminarHerramienta(x, y) {
  if (!toque) return;
  const m = aMundo(x, y);
  if (herramienta === "pared") {
    if (trazo && Math.hypot(trazo.x2 - trazo.x1, trazo.y2 - trazo.y1) >= 0.25) {
      guardarHistorial();
      paredesLibres.push([r2(trazo.x1), r2(trazo.y1), r2(trazo.x2), r2(trazo.y2), r2(grosor), texturaPared]);
      cambioHecho();
    }
  } else if (herramienta === "bloque") {
    if (pintando !== null) {
      cambioHecho();
    } else if (!toque.movido) {
      const f = Math.floor(m[1]);
      const col = Math.floor(m[0]);
      if (celdaEditable(f, col)) {
        guardarHistorial();
        mapa[f][col] = mapa[f][col] === bloqueActual ? 0 : bloqueActual;
        cambioHecho();
      }
    }
  } else if (herramienta === "borrar" && !toque.movido) {
    borrarEn(m[0], m[1]);
  } else if (herramienta === "inicio" && !toque.movido) {
    ponerInicio(m[0], m[1]);
  }
  toque = null;
  trazo = null;
  pintando = null;
}

// ----- Mover y hacer zoom con dos dedos -----

function empezarGesto() {
  toque = null;
  trazo = null;
  pintando = null;
  const dedos = Array.from(punteros.values());
  const a = dedos[0];
  const b = dedos[1];
  gesto = {
    dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
    zoom: vista.zoom,
    mundo: aMundo((a.x + b.x) / 2, (a.y + b.y) / 2)
  };
}

function moverGesto() {
  const dedos = Array.from(punteros.values());
  const a = dedos[0];
  const b = dedos[1];
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
  vista.zoom = Math.max(8, Math.min(64, gesto.zoom * d / gesto.dist));
  vista.x = gesto.mundo[0] - (mx - c.width / 2) / vista.zoom;
  vista.y = gesto.mundo[1] - (my - edAreaAlto() / 2) / vista.zoom;
}

// ----- Botones y paneles -----

function edRectBoton(i) {
  const n = edBotones.length;
  const sep = 4;
  const w = (c.width - 8 - sep * (n - 1)) / n;
  return { x: 4 + i * (w + sep), y: c.height - ED_BARRA + 2, w: w, h: ED_BARRA - 6 };
}

function edRectGrosor(i) {
  const xs = [8, 58, 184];
  const ws = [44, 120, 44];
  return { x: xs[i], y: edAreaAlto() - 46, w: ws[i], h: 40 };
}

function edRectPanel() {
  const w = Math.min(c.width - 24, 460);
  const h = 232;
  return { x: (c.width - w) / 2, y: Math.max(8, (c.height - h) / 2), w: w, h: h };
}

function edRectPanelBoton(i) {
  const p = edRectPanel();
  const w = (p.w - 36) / 2;
  return { x: p.x + 12 + (i % 2) * (w + 12), y: p.y + 52 + Math.floor(i / 2) * 56, w: w, h: 46 };
}

function edBotonEn(x, y) {
  if (panelAbierto) {
    for (let i = 0; i < edPanel.length; i++) {
      if (dentro(x, y, edRectPanelBoton(i))) return "p" + i;
    }
    return dentro(x, y, edRectPanel()) ? "p-" : "p5";
  }
  for (let i = 0; i < edBotones.length; i++) {
    if (dentro(x, y, edRectBoton(i))) return "b:" + edBotones[i].id;
  }
  if (herramienta === "pared") {
    for (let i = 0; i < 3; i++) {
      if (dentro(x, y, edRectGrosor(i))) return "g" + i;
    }
  }
  return null;
}

function ejecutarBoton(id) {
  if (id === "p-") return;
  if (id.startsWith("b:")) {
    const b = id.slice(2);
    if (b === "deshacer") deshacer();
    else if (b === "archivo") panelAbierto = true;
    else if (b === "probar") probar();
    else herramienta = b;
  } else if (id.startsWith("g")) {
    const i = Number(id.slice(1));
    if (i === 0) grosor = Math.max(0.05, r2(grosor - 0.05));
    if (i === 2) grosor = Math.min(1, r2(grosor + 0.05));
  } else if (id.startsWith("p")) {
    const i = Number(id.slice(1));
    if (i === 0) exportarNivel();
    if (i === 1) {
      entrada.value = "";
      entrada.click();
    }
    if (i === 2) pegarNivel();
    if (i === 3) nuevoVacio();
    if (i === 4) restaurarPrueba();
    panelAbierto = false;
  }
}

// ----- Exportar e importar -----

const entrada = document.createElement("input");
entrada.type = "file";
entrada.accept = ".json,application/json,text/plain";
entrada.onchange = () => {
  const archivo = entrada.files[0];
  if (!archivo) return;
  const lector = new FileReader();
  lector.onload = () => cargarNivelTexto(String(lector.result));
  lector.readAsText(archivo);
};

function descargarArchivo(texto) {
  const blob = new Blob([texto], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "nivel.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function exportarNivel() {
  const texto = JSON.stringify(nivelAObjeto());
  descargarArchivo(texto);
  let copiado = false;
  try {
    await navigator.clipboard.writeText(texto);
    copiado = true;
  } catch (e) {}
  avisar(copiado ? "Nivel descargado y copiado" : "Nivel descargado");
}

async function pegarNivel() {
  let texto = null;
  try {
    texto = await navigator.clipboard.readText();
  } catch (e) {}
  if (!texto) texto = prompt("Pega aquí el texto del nivel:");
  if (texto) cargarNivelTexto(texto);
}

function cargarNivelTexto(texto) {
  if (texto.length > 2000000) {
    avisar("El archivo es demasiado grande");
    return;
  }
  let n;
  try {
    n = JSON.parse(texto);
  } catch (e) {
    avisar("El texto no es un nivel válido");
    return;
  }
  const error = validarNivel(n);
  if (error) {
    avisar("Nivel no válido: " + error);
    return;
  }
  guardarHistorial();
  aplicarNivel(n);
  guardarNivel();
  avisar("Nivel importado");
}

function nuevoVacio() {
  guardarHistorial();
  const filas = [];
  for (let f = 0; f < 40; f++) {
    let fila = "";
    for (let col = 0; col < 40; col++) {
      fila += (f === 0 || col === 0 || f === 39 || col === 39) ? "1" : "0";
    }
    filas.push(fila);
  }
  aplicarNivel({ mapa: filas, paredes: [], inicio: [2.5, 2.5, 0] });
  guardarNivel();
  avisar("Nivel vacío creado");
}

function restaurarPrueba() {
  guardarHistorial();
  aplicarNivel({
    mapa: mapaPrueba.map(fila => fila.join("")),
    paredes: paredesPrueba,
    inicio: [1.5, 1.5, 0]
  });
  guardarNivel();
  avisar("Nivel de prueba restaurado");
}

// ----- Toques -----

c.addEventListener("pointerdown", e => {
  if (estado !== "editor") return;
  if (performance.now() - edEntroEn < 300) return;
  const x = e.clientX;
  const y = e.clientY;
  punteros.set(e.pointerId, { x: x, y: y });
  if (punteros.size === 1) {
    const b = edBotonEn(x, y);
    if (b) {
      botonDown = b;
      return;
    }
    empezarHerramienta(x, y);
  } else if (punteros.size === 2 && !botonDown && !panelAbierto) {
    empezarGesto();
  }
});

c.addEventListener("pointermove", e => {
  if (estado !== "editor" || !punteros.has(e.pointerId)) return;
  punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesto && punteros.size >= 2) {
    moverGesto();
  } else if (!botonDown && !panelAbierto && punteros.size === 1) {
    moverHerramienta(e.clientX, e.clientY);
  }
});

function edSoltar(e) {
  if (estado !== "editor" || !punteros.has(e.pointerId)) return;
  punteros.delete(e.pointerId);
  if (botonDown) {
    const b = botonDown;
    botonDown = null;
    if (e.type === "pointerup" && edBotonEn(e.clientX, e.clientY) === b) ejecutarBoton(b);
    return;
  }
  if (gesto) {
    if (punteros.size < 2) gesto = null;
    return;
  }
  if (e.type === "pointerup") terminarHerramienta(e.clientX, e.clientY);
  toque = null;
  trazo = null;
  pintando = null;
}
c.addEventListener("pointerup", edSoltar);
c.addEventListener("pointercancel", edSoltar);

c.addEventListener("wheel", e => {
  if (estado !== "editor") return;
  e.preventDefault();
  const antes = aMundo(e.clientX, e.clientY);
  vista.zoom = Math.max(8, Math.min(64, vista.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
  const despues = aMundo(e.clientX, e.clientY);
  vista.x += antes[0] - despues[0];
  vista.y += antes[1] - despues[1];
}, { passive: false });

// ----- Dibujo -----

function edTexto(texto, x, y, tam, alinea, color) {
  ctx.font = tam + "px sans-serif";
  ctx.textAlign = alinea;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(texto, x, y);
}

function edPoligono(q) {
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const p = aPantalla(q[i][0], q[i][1]);
    if (i === 0) ctx.moveTo(p[0], p[1]);
    else ctx.lineTo(p[0], p[1]);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function edDibujar() {
  const H = edAreaAlto();
  const z = vista.zoom;
  const cols = mapa[0].length;
  const filas = mapa.length;

  ctx.fillStyle = "#0d1014";
  ctx.fillRect(0, 0, c.width, c.height);

    if (capaSucia) reconstruirCapa();
  const base0 = aPantalla(0, 0);
  ctx.imageSmoothingEnabled = z < capaPx;
  ctx.drawImage(capa, base0[0], base0[1], cols * z, filas * z);

  const esq = aPantalla(0, 0);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#445566";
  ctx.strokeRect(esq[0] - 1, esq[1] - 1, cols * z + 1, filas * z + 1);

  ctx.lineWidth = 1;

  if (trazo) {
    const largo = Math.hypot(trazo.x2 - trazo.x1, trazo.y2 - trazo.y1);
    if (largo > 0.01) {
      ctx.fillStyle = "rgba(255,230,120,0.85)";
      ctx.strokeStyle = "rgba(255,230,120,0.85)";
      edPoligono(esquinas(trazo.x1, trazo.y1, trazo.x2, trazo.y2, grosor));
      const p = aPantalla(trazo.x2, trazo.y2);
      edTexto(largo.toFixed(2), p[0] + 14, p[1] - 14, 16, "left", "#ffe678");
    }
  }

  const s = aPantalla(spawn.x, spawn.y);
  const r = Math.max(8, z * 0.4);
  ctx.save();
  ctx.translate(s[0], s[1]);
  ctx.rotate(spawn.angulo);
  ctx.fillStyle = inicioValido() ? "#3ddc84" : "#ff5252";
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(-r * 0.7, -r * 0.7);
  ctx.lineTo(-r * 0.7, r * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "#0b0e12";
  ctx.fillRect(0, H, c.width, ED_BARRA);
  for (let i = 0; i < edBotones.length; i++) {
    const b = edRectBoton(i);
    ctx.fillStyle = edBotones[i].id === herramienta ? "#b00" : "#2a323b";
    ctx.fillRect(b.x, b.y, b.w, b.h);
    edTexto(edBotones[i].texto, b.x + b.w / 2, b.y + b.h / 2, 18, "center", "white");
  }

  if (herramienta === "pared") {
    for (let i = 0; i < 3; i++) {
      const b = edRectGrosor(i);
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(b.x, b.y, b.w, b.h);
      const texto = i === 0 ? "−" : i === 2 ? "+" : "Grosor " + grosor.toFixed(2);
      edTexto(texto, b.x + b.w / 2, b.y + b.h / 2, 18, "center", "white");
    }
  }

  edTexto(edAyudas[herramienta], 10, 14, 14, "left", "rgba(255,255,255,0.7)");

  if (performance.now() < avisoHasta) {
    ctx.font = "18px sans-serif";
    const ancho = ctx.measureText(aviso).width + 28;
    ctx.fillStyle = "rgba(0,0,0,0.8)";
    ctx.fillRect((c.width - ancho) / 2, 40, ancho, 34);
    edTexto(aviso, c.width / 2, 57, 18, "center", "white");
  }

  if (panelAbierto) {
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, 0, c.width, c.height);
    const p = edRectPanel();
    ctx.fillStyle = "#1a2028";
    ctx.fillRect(p.x, p.y, p.w, p.h);
    edTexto("Archivo", p.x + p.w / 2, p.y + 26, 22, "center", "white");
    for (let i = 0; i < edPanel.length; i++) {
      const b = edRectPanelBoton(i);
      ctx.fillStyle = "#2a323b";
      ctx.fillRect(b.x, b.y, b.w, b.h);
      edTexto(edPanel[i], b.x + b.w / 2, b.y + b.h / 2, 18, "center", "white");
    }
  }

  dibujarBotonSup("Volver");
}

// ----- Conectar con el juego -----

function edEntrar() {
  if (edPrimera) {
    vista.x = spawn.x;
    vista.y = spawn.y;
    edPrimera = false;
  }
  panelAbierto = false;
  punteros.clear();
  gesto = null;
  toque = null;
  trazo = null;
  pintando = null;
  botonDown = null;
  edEntroEn = performance.now();
}

const irAOriginal = irA;
irA = function (nuevo) {
  if (nuevo === "editor" && estado !== "editor") edEntrar();
  if (nuevo === "juego" && estado !== "pausa") colocarJugador();
  irAOriginal(nuevo);
};

dibujarPantallaVacia = edDibujar;

cargarNivelGuardado();
colocarJugador();
