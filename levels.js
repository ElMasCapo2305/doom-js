// ===== Gestor de niveles (niveles.js) =====
// Se carga después de editor.js y reutiliza sus funciones.

const NV_INDICE = "niveles_indice";
const NV_ACTIVO = "nivel_activo";
let nivelesLista = [];
let nivelActual = null;
let nvScroll = 0;
let nvToque = null;
let nvPanel = null;
let nvEntroEn = 0;

// ----- Guardado de niveles -----

function leerIndice() {
  nivelesLista = [];
  try {
    const t = JSON.parse(localStorage.getItem(NV_INDICE));
    if (Array.isArray(t)) {
      for (const e of t) {
        if (e && typeof e.id === "string" && typeof e.nombre === "string") {
          nivelesLista.push({
            id: e.id,
            nombre: e.nombre,
            mod: Number(e.mod) || 0,
            info: String(e.info || "")
          });
        }
      }
    }
  } catch (err) {}
}

function guardarIndice() {
  nivelesLista.sort((a, b) => b.mod - a.mod);
  try {
    localStorage.setItem(NV_INDICE, JSON.stringify(nivelesLista));
  } catch (err) {
    avisar("No hay espacio para guardar");
  }
}

function leerNivel(id) {
  try {
    const n = JSON.parse(localStorage.getItem("nivel:" + id));
    return n && !validarNivel(n) ? n : null;
  } catch (err) {
    return null;
  }
}

function escribirNivel(id, obj) {
  try {
    localStorage.setItem("nivel:" + id, JSON.stringify(obj));
    return true;
  } catch (err) {
    avisar("No hay espacio para guardar");
    return false;
  }
}

function nuevoId() {
  return "n" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
}

function infoNivel(obj) {
  const n = obj.paredes ? obj.paredes.length : 0;
  return obj.mapa[0].length + "×" + obj.mapa.length + " · " + n + " paredes";
}

function crearEntrada(nombre, obj) {
  const id = nuevoId();
  escribirNivel(id, obj);
  nivelesLista.push({ id: id, nombre: nombre, mod: Date.now(), info: infoNivel(obj) });
  guardarIndice();
  return id;
}

function nivelVacioObj() {
  return {
    version: 1,
    mapa: Array(40).fill("0".repeat(40)),
    paredes: [],
    inicio: [20.5, 20.5, 0]
  };
}

function nombreActual() {
  const e = nivelesLista.find(x => x.id === nivelActual);
  return e ? e.nombre : "Nivel";
}

// Sustituyen a las versiones de editor.js

function nivelAObjeto() {
  return {
    version: 1,
    nombre: nombreActual(),
    mapa: mapa.map(fila => fila.join("")),
    paredes: paredesLibres.map(p => p.slice()),
    inicio: [spawn.x, spawn.y, spawn.angulo]
  };
}

function guardarNivel() {
  if (!nivelActual) return;
  const obj = nivelAObjeto();
  if (!escribirNivel(nivelActual, obj)) return;
  const e = nivelesLista.find(x => x.id === nivelActual);
  if (e) {
    e.mod = Date.now();
    e.info = infoNivel(obj);
    guardarIndice();
  }
}

function descargarArchivo(texto, nombre) {
  const limpio = (nombre || nombreActual()).replace(/[^\wáéíóúüñÁÉÍÓÚÜÑ -]/g, "").trim() || "nivel";
  const blob = new Blob([texto], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = limpio + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function nuevoVacio() {
  guardarHistorial();
  aplicarNivel(nivelVacioObj());
  guardarNivel();
  avisar("Nivel vaciado");
}

function restaurarPrueba() {
  renombrarNivel(nivelActual);
}

// ----- Acciones sobre niveles -----

function nuevoNivel() {
  let n = nivelesLista.length + 1;
  while (nivelesLista.some(e => e.nombre === "Nivel " + n)) n++;
  const id = crearEntrada("Nivel " + n, nivelVacioObj());
  abrirNivel(id, false);
}

function abrirNivel(id, jugar) {
  const obj = leerNivel(id);
  if (!obj) {
    avisar("No se pudo abrir el nivel");
    return;
  }
  aplicarNivel(obj);
  nivelActual = id;
  try { localStorage.setItem(NV_ACTIVO, id); } catch (err) {}
  historial.length = 0;
  vista.x = spawn.x;
  vista.y = spawn.y;
  irA(jugar ? "juego" : "editor");
}

function duplicarNivel(id) {
  const obj = leerNivel(id);
  const e = nivelesLista.find(x => x.id === id);
  if (!obj || !e) return;
  crearEntrada(e.nombre + " (copia)", obj);
  avisar("Nivel duplicado");
}

function renombrarNivel(id) {
  const e = nivelesLista.find(x => x.id === id);
  if (!e) return;
  const nuevo = prompt("Nombre del nivel:", e.nombre);
  if (!nuevo || !nuevo.trim()) return;
  e.nombre = nuevo.trim().slice(0, 40);
  guardarIndice();
  avisar("Nivel renombrado");
}

function borrarNivel(id) {
  const e = nivelesLista.find(x => x.id === id);
  if (!e || !confirm("¿Borrar «" + e.nombre + "»? No se puede deshacer.")) return;
  try { localStorage.removeItem("nivel:" + id); } catch (err) {}
  nivelesLista = nivelesLista.filter(x => x.id !== id);
  if (nivelesLista.length === 0) crearEntrada("Nivel 1", nivelVacioObj());
  guardarIndice();
  if (id === nivelActual) {
    const otro = nivelesLista[0];
    const obj = leerNivel(otro.id);
    if (obj) {
      aplicarNivel(obj);
      nivelActual = otro.id;
      try { localStorage.setItem(NV_ACTIVO, otro.id); } catch (err) {}
      colocarJugador();
    }
  }
  avisar("Nivel borrado");
}

async function exportarPorId(id) {
  const obj = leerNivel(id);
  const e = nivelesLista.find(x => x.id === id);
  if (!obj || !e) return;
  obj.nombre = e.nombre;
  const texto = JSON.stringify(obj);
  descargarArchivo(texto, e.nombre);
  let copiado = false;
  try {
    await navigator.clipboard.writeText(texto);
    copiado = true;
  } catch (err) {}
  avisar(copiado ? "Nivel descargado y copiado" : "Nivel descargado");
}

const nvEntrada = document.createElement("input");
nvEntrada.type = "file";
nvEntrada.accept = ".json,application/json,text/plain";
nvEntrada.onchange = () => {
  const archivo = nvEntrada.files[0];
  if (!archivo) return;
  const lector = new FileReader();
  lector.onload = () => importarNivelNuevo(String(lector.result), archivo.name.replace(/\.[^.]*$/, ""));
  lector.readAsText(archivo);
};

function importarNivelNuevo(texto, sugerido) {
  if (texto.length > 2000000) {
    avisar("El archivo es demasiado grande");
    return;
  }
  let n;
  try {
    n = JSON.parse(texto);
  } catch (err) {
    avisar("El texto no es un nivel válido");
    return;
  }
  const error = validarNivel(n);
  if (error) {
    avisar("Nivel no válido: " + error);
    return;
  }
  const nombre = (typeof n.nombre === "string" && n.nombre.trim() ? n.nombre.trim() : sugerido || "Importado").slice(0, 40);
  crearEntrada(nombre, {
    version: 1,
    mapa: n.mapa,
    paredes: n.paredes || [],
    inicio: n.inicio || [1.5, 1.5, 0]
  });
  avisar("Nivel importado");
}

async function pegarNivelNuevo() {
  let texto = null;
  try {
    texto = await navigator.clipboard.readText();
  } catch (err) {}
  if (!texto) texto = prompt("Pega aquí el texto del nivel:");
  if (texto) importarNivelNuevo(texto, "Importado");
}

// ----- Pantalla de niveles -----

function haceTiempo(t) {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return "ahora";
  if (s < 3600) return "hace " + Math.floor(s / 60) + " min";
  if (s < 86400) return "hace " + Math.floor(s / 3600) + " h";
  return "hace " + Math.floor(s / 86400) + " d";
}

function nvRectBoton(i) {
  return [
    { x: 170, y: 6, w: 150, h: 44 },
    { x: 330, y: 6, w: 120, h: 44 }
  ][i];
}

function nvRectFila(i) {
  return { x: 12, y: 64 + i * 72 - nvScroll, w: c.width - 24, h: 64 };
}

function nvRectMas(i) {
  const r = nvRectFila(i);
  return { x: r.x + r.w - 84, y: r.y + 10, w: 72, h: 44 };
}

function nvMaxScroll() {
  return Math.max(0, nivelesLista.length * 72 + 8 - (c.height - 64));
}

function nvRectPanel() {
  const filas = Math.ceil(nvPanel.items.length / 2);
  const w = Math.min(c.width - 24, 460);
  const h = 52 + filas * 56 + 8;
  return { x: (c.width - w) / 2, y: Math.max(8, (c.height - h) / 2), w: w, h: h };
}

function nvRectPanelItem(i) {
  const p = nvRectPanel();
  const w = (p.w - 36) / 2;
  return { x: p.x + 12 + (i % 2) * (w + 12), y: p.y + 52 + Math.floor(i / 2) * 56, w: w, h: 46 };
}

function nvMenuNivel(i) {
  const e = nivelesLista[i];
  nvPanel = {
    titulo: e.nombre,
    items: [
      { texto: "Jugar", accion: () => abrirNivel(e.id, true) },
      { texto: "Renombrar", accion: () => renombrarNivel(e.id) },
      { texto: "Duplicar", accion: () => duplicarNivel(e.id) },
      { texto: "Exportar", accion: () => exportarPorId(e.id) },
      { texto: "Borrar", accion: () => borrarNivel(e.id) },
      { texto: "Cerrar", accion: null }
    ]
  };
}

function nvMenuImportar() {
  nvPanel = {
    titulo: "Importar nivel",
    items: [
      { texto: "Desde archivo", accion: () => { nvEntrada.value = ""; nvEntrada.click(); } },
      { texto: "Pegar texto", accion: () => pegarNivelNuevo() },
      { texto: "Cerrar", accion: null }
    ]
  };
}

function nvTap(x, y) {
  if (nvPanel) {
    const items = nvPanel.items;
    for (let i = 0; i < items.length; i++) {
      if (dentro(x, y, nvRectPanelItem(i))) {
        const accion = items[i].accion;
        nvPanel = null;
        if (accion) accion();
        return;
      }
    }
    if (!dentro(x, y, nvRectPanel())) nvPanel = null;
    return;
  }
  if (dentro(x, y, nvRectBoton(0))) {
    nuevoNivel();
    return;
  }
  if (dentro(x, y, nvRectBoton(1))) {
    nvMenuImportar();
    return;
  }
  if (y < 60) return;
  for (let i = 0; i < nivelesLista.length; i++) {
    if (dentro(x, y, nvRectFila(i))) {
      if (dentro(x, y, nvRectMas(i))) nvMenuNivel(i);
      else abrirNivel(nivelesLista[i].id, false);
      return;
    }
  }
}

function nvDibujar() {
  nvScroll = Math.min(nvScroll, nvMaxScroll());
  ctx.fillStyle = "#0d1014";
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 60, c.width, c.height - 60);
  ctx.clip();
  for (let i = 0; i < nivelesLista.length; i++) {
    const r = nvRectFila(i);
    if (r.y + r.h < 60 || r.y > c.height) continue;
    const e = nivelesLista[i];
    const activo = e.id === nivelActual;
    ctx.fillStyle = activo ? "#26323d" : "#1a2028";
    ctx.fillRect(r.x, r.y, r.w, r.h);
    edTexto(e.nombre, r.x + 14, r.y + 22, 22, "left", "white");
    edTexto(e.info + " · " + haceTiempo(e.mod) + (activo ? " · activo" : ""),
            r.x + 14, r.y + 47, 14, "left", "rgba(255,255,255,0.6)");
    const m = nvRectMas(i);
    ctx.fillStyle = "#2a323b";
    ctx.fillRect(m.x, m.y, m.w, m.h);
    edTexto("Más", m.x + m.w / 2, m.y + m.h / 2, 18, "center", "white");
  }
  ctx.restore();

  ctx.fillStyle = "#0d1014";
  ctx.fillRect(0, 0, c.width, 58);
  edTexto("Mis niveles", 12, 28, 22, "left", "#ff6b6b");
  const textos = ["+ Nuevo nivel", "Importar"];
  for (let i = 0; i < 2; i++) {
    const b = nvRectBoton(i);
    ctx.fillStyle = "#2a323b";
    ctx.fillRect(b.x, b.y, b.w, b.h);
    edTexto(textos[i], b.x + b.w / 2, b.y + b.h / 2, 18, "center", "white");
  }

  if (performance.now() < avisoHasta) {
    ctx.font = "18px sans-serif";
    const ancho = ctx.measureText(aviso).width + 28;
    ctx.fillStyle = "rgba(0,0,0,0.8)";
    ctx.fillRect((c.width - ancho) / 2, c.height - 56, ancho, 34);
    edTexto(aviso, c.width / 2, c.height - 39, 18, "center", "white");
  }

  if (nvPanel) {
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, 0, c.width, c.height);
    const p = nvRectPanel();
    ctx.fillStyle = "#1a2028";
    ctx.fillRect(p.x, p.y, p.w, p.h);
    edTexto(nvPanel.titulo, p.x + p.w / 2, p.y + 26, 20, "center", "white");
    for (let i = 0; i < nvPanel.items.length; i++) {
      const r = nvRectPanelItem(i);
      ctx.fillStyle = "#2a323b";
      ctx.fillRect(r.x, r.y, r.w, r.h);
      edTexto(nvPanel.items[i].texto, r.x + r.w / 2, r.y + r.h / 2, 18, "center", "white");
    }
  }

  dibujarBotonSup("Volver");
}

// ----- Toques de la pantalla de niveles -----

c.addEventListener("pointerdown", e => {
  if (estado !== "niveles" || performance.now() - nvEntroEn < 300) return;
  nvToque = { x: e.clientX, y: e.clientY, id: e.pointerId, scroll: nvScroll, movido: false };
});

c.addEventListener("pointermove", e => {
  if (estado !== "niveles" || !nvToque || e.pointerId !== nvToque.id) return;
  const dy = e.clientY - nvToque.y;
  if (!nvToque.movido && Math.abs(dy) > 8) nvToque.movido = true;
  if (nvToque.movido && !nvPanel) {
    nvScroll = Math.max(0, Math.min(nvMaxScroll(), nvToque.scroll - dy));
  }
});

function nvSoltar(e) {
  if (estado !== "niveles" || !nvToque || e.pointerId !== nvToque.id) return;
  const t = nvToque;
  nvToque = null;
  if (e.type === "pointerup" && !t.movido) nvTap(e.clientX, e.clientY);
}
c.addEventListener("pointerup", nvSoltar);
c.addEventListener("pointercancel", nvSoltar);

c.addEventListener("wheel", e => {
  if (estado !== "niveles") return;
  e.preventDefault();
  nvScroll = Math.max(0, Math.min(nvMaxScroll(), nvScroll + e.deltaY));
}, { passive: false });

// ----- Conexión con el resto del juego -----

menus.menu.opciones[1].destino = "niveles";
edPanel[3] = "Vaciar nivel";
edPanel[4] = "Renombrar";

const dibujarEditor0 = dibujarPantallaVacia;
dibujarPantallaVacia = function () {
  if (estado === "niveles") nvDibujar();
  else dibujarEditor0();
};

const irAPrevio = irA;
irA = function (nuevo) {
  if (nuevo === "editor") volverA = "niveles";
  if (nuevo === "niveles") {
    volverA = "menu";
    if (estado !== "niveles") {
      nvEntroEn = performance.now();
      nvPanel = null;
      nvToque = null;
    }
  }
  if (nuevo === "juego" && estado !== "pausa") {
    menus.pausa.opciones[2] = estado === "editor"
      ? { texto: "Volver al editor", destino: "editor" }
      : { texto: "Salir al menú", destino: "menu" };
  }
  irAPrevio(nuevo);
};

function iniciarNiveles() {
  leerIndice();
  if (nivelesLista.length === 0) {
    let inicial = null;
    let nombre = "Nivel de prueba";
    try {
      const viejo = JSON.parse(localStorage.getItem("nivel"));
      if (viejo && !validarNivel(viejo)) {
        inicial = viejo;
        nombre = "Mi nivel anterior";
      }
    } catch (err) {}
    if (!inicial) {
      inicial = {
        version: 1,
        mapa: mapaPrueba.map(fila => fila.join("")),
        paredes: paredesPrueba,
        inicio: [1.5, 1.5, 0]
      };
    }
    crearEntrada(nombre, inicial);
    try { localStorage.removeItem("nivel"); } catch (err) {}
  }
  let id = null;
  try { id = localStorage.getItem(NV_ACTIVO); } catch (err) {}
  if (!nivelesLista.some(e => e.id === id)) id = nivelesLista[0].id;
  const obj = leerNivel(id);
  if (obj) {
    aplicarNivel(obj);
    nivelActual = id;
    colocarJugador();
  }
}
iniciarNiveles();
