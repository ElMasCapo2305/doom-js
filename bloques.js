// ===== Bloques y pestañas (bloques.js) =====
// Se carga DESPUÉS de paneles.js.

const bloques = [];
let bloqueActual = 1;
let bqScroll = 0;
let bqToque = null;
let bqEntroEn = 0;

function bloquesPorDefecto() {
  return [{ nombre: "Ladrillo", textura: "ladrillo" }];
}

// ----- Colores medios de las texturas (para el mapa del editor y el minimapa) -----

function colorMedio(t) {
  if (!t.medio) {
    let r = 0;
    let g = 0;
    let b = 0;
    const n = t.pix.length;
    for (let i = 0; i < n; i++) {
      const p = t.pix[i];
      r += p & 255;
      g += (p >> 8) & 255;
      b += (p >> 16) & 255;
    }
    t.medio = [r / n, g / n, b / n];
  }
  return t.medio;
}

function cssColor(m, k) {
  const q = v => Math.min(255, Math.round(v * k));
  return "rgb(" + q(m[0]) + "," + q(m[1]) + "," + q(m[2]) + ")";
}

function texturaDeBloque(v) {
  const b = bloques[v - 1];
  return biblioteca[b ? indiceTextura(b.textura) : 0];
}

function colorDeCelda(v, k) {
  return cssColor(colorMedio(texturaDeBloque(v)), k);
}

// ----- Sustituyen a funciones de otros archivos -----

texturaDeCelda = function (valor) {
  const b = bloques[valor - 1];
  return b ? indiceTextura(b.textura) : 0;
};

celdaEditable = (function (base) {
  return function (f, col) {
    return bloques.length > 0 && base(f, col);
  };
})(celdaEditable);

aplicarNivel = function (n) {
  mapa.length = 0;
  for (const fila of n.mapa) mapa.push(fila.split("").map(ch => parseInt(ch, 36)));
  bloques.length = 0;
  const lista = Array.isArray(n.bloques) ? n.bloques : bloquesPorDefecto();
  for (const b of lista) bloques.push({ nombre: b.nombre, textura: b.textura });
  paredesLibres.length = 0;
  for (const p of (n.paredes || [])) paredesLibres.push(p.slice());
  const i = n.inicio || [1.5, 1.5, 0];
  spawn.x = i[0];
  spawn.y = i[1];
  spawn.angulo = i[2];
  if (bloqueActual < 1 || bloqueActual > bloques.length) bloqueActual = 1;
  reconstruir();
};

nivelAObjeto = function () {
  return {
    version: 2,
    nombre: nombreActual(),
    bloques: bloques.map(b => ({ nombre: b.nombre, textura: b.textura })),
    mapa: mapa.map(fila => fila.map(v => v.toString(36)).join("")),
    paredes: paredesLibres.map(p => p.slice()),
    inicio: [spawn.x, spawn.y, spawn.angulo]
  };
};

validarNivel = (function (base) {
  return function (n) {
    if (!n || typeof n !== "object" || !Array.isArray(n.mapa)) return base(n);
    let maximo = 0;
    const limpias = [];
    for (const fila of n.mapa) {
      if (typeof fila !== "string" || !/^[0-9a-z]+$/.test(fila)) return "filas del mapa incorrectas";
      for (const ch of fila) maximo = Math.max(maximo, parseInt(ch, 36));
      limpias.push(fila.replace(/[^01]/g, "0"));
    }
    const error = base(Object.assign({}, n, { mapa: limpias }));
    if (error) return error;
    let cuantos = 1;
    if (n.bloques !== undefined) {
      if (!Array.isArray(n.bloques) || n.bloques.length > 35) return "lista de bloques incorrecta";
      for (const b of n.bloques) {
        if (!b || typeof b.nombre !== "string" || typeof b.textura !== "string" ||
            b.nombre.length > 30 || b.textura.length > 40) {
          return "bloque incorrecto";
        }
      }
      cuantos = n.bloques.length;
    }
    if (maximo > cuantos) return "hay casillas con bloques que no existen";
    return null;
  };
})(validarNivel);

nivelVacioObj = function () {
  return {
    version: 2,
    bloques: [],
    mapa: Array(40).fill("0".repeat(40)),
    paredes: [],
    inicio: [20.5, 20.5, 0]
  };
};

nuevoVacio = function () {
  guardarHistorial();
  const obj = nivelVacioObj();
  obj.bloques = bloques.map(b => ({ nombre: b.nombre, textura: b.textura }));
  aplicarNivel(obj);
  guardarNivel();
  avisar("Nivel vaciado");
};

importarNivelNuevo = function (texto, sugerido) {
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
    version: 2,
    bloques: n.bloques,
    mapa: n.mapa,
    paredes: n.paredes || [],
    inicio: n.inicio || [1.5, 1.5, 0]
  });
  avisar("Nivel importado");
};

reconstruirCapa = function () {
  const cols = mapa[0].length;
  const filas = mapa.length;
  capaPx = Math.max(6, Math.min(32, Math.floor(2048 / Math.max(cols, filas))));
  capa.width = cols * capaPx;
  capa.height = filas * capaPx;
  const t = capa.getContext("2d");
  t.fillStyle = "#1e252d";
  t.fillRect(0, 0, capa.width, capa.height);

  const grupos = [];
  for (let f = 0; f < filas; f++) {
    for (let col = 0; col < cols; col++) {
      const v = mapa[f][col];
      if (v > 0) {
        if (!grupos[v]) grupos[v] = [];
        grupos[v].push(col, f);
      }
    }
  }
  for (let v = 1; v < grupos.length; v++) {
    if (!grupos[v]) continue;
    t.fillStyle = colorDeCelda(v, 1.25);
    t.beginPath();
    const g = grupos[v];
    for (let i = 0; i < g.length; i += 2) t.rect(g[i] * capaPx, g[i + 1] * capaPx, capaPx, capaPx);
    t.fill();
  }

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

  t.strokeStyle = "#78c8ff";
  for (const w of paredesLibres) {
    const q = esquinas(w[0], w[1], w[2], w[3], w[4]);
    t.fillStyle = cssColor(colorMedio(biblioteca[indiceTextura(w[5])]), 1.25);
    t.beginPath();
    t.moveTo(q[0][0] * capaPx, q[0][1] * capaPx);
    for (let i = 1; i < 4; i++) t.lineTo(q[i][0] * capaPx, q[i][1] * capaPx);
    t.closePath();
    t.fill();
    t.stroke();
  }
  capaSucia = false;
};

construirMinimapa = function () {
  minimapa.width = mapa[0].length * PXC;
  minimapa.height = mapa.length * PXC;
  const t = minimapa.getContext("2d");
  for (let f = 0; f < mapa.length; f++) {
    for (let col = 0; col < mapa[f].length; col++) {
      const v = mapa[f][col];
      t.fillStyle = v > 0 ? colorDeCelda(v, 1.4) : "rgb(40,40,40)";
      t.fillRect(col * PXC, f * PXC, PXC - 1, PXC - 1);
    }
  }
  t.lineWidth = 2;
  t.strokeStyle = "rgb(120,200,255)";
  for (const p of paredesLibres) {
    const q = esquinas(p[0], p[1], p[2], p[3], p[4]);
    t.fillStyle = cssColor(colorMedio(biblioteca[indiceTextura(p[5])]), 1.4);
    t.beginPath();
    t.moveTo(q[0][0] * PXC, q[0][1] * PXC);
    for (let i = 1; i < 4; i++) t.lineTo(q[i][0] * PXC, q[i][1] * PXC);
    t.closePath();
    t.fill();
    t.stroke();
  }
};

// ----- Acciones sobre los bloques -----

function cambioBloques() {
  reconstruir();
  guardarNivel();
}

function contarBloques() {
  const n = new Array(bloques.length + 2).fill(0);
  for (const fila of mapa) {
    for (const v of fila) {
      if (v > 0 && v < n.length) n[v]++;
    }
  }
  return n;
}

function nuevoBloque() {
  if (bloques.length >= 35) {
    avisar("Máximo 35 bloques por nivel");
    return;
  }
  guardarHistorial();
  let n = bloques.length + 1;
  while (bloques.some(b => b.nombre === "Bloque " + n)) n++;
  bloques.push({ nombre: "Bloque " + n, textura: biblioteca[0].id });
  if (bloques.length === 1) bloqueActual = 1;
  cambioBloques();
  cambiarTexturaBloque(bloques.length - 1);
}

function cambiarTexturaBloque(i) {
  const items = biblioteca.map(t => ({ nombre: t.nombre, mini: miniaturaTextura(t) }));
  abrirSelector("Textura de «" + bloques[i].nombre + "»", items, indiceTextura(bloques[i].textura), k => {
    guardarHistorial();
    bloques[i].textura = biblioteca[k].id;
    cambioBloques();
  });
}

function renombrarBloque(i) {
  const nuevo = prompt("Nombre del bloque:", bloques[i].nombre);
  if (!nuevo || !nuevo.trim()) return;
  guardarHistorial();
  bloques[i].nombre = nuevo.trim().slice(0, 30);
  cambioBloques();
}

function borrarBloque(i) {
  const v = i + 1;
  const usos = contarBloques()[v];
  if (usos > 0) {
    avisar("No se puede borrar: lo usan " + usos + " casillas");
    return;
  }
  if (!confirm("¿Borrar el bloque «" + bloques[i].nombre + "»?")) return;
  guardarHistorial();
  bloques.splice(i, 1);
  for (const fila of mapa) {
    for (let k = 0; k < fila.length; k++) {
      if (fila[k] > v) fila[k]--;
    }
  }
  if (bloqueActual === v) bloqueActual = 1;
  else if (bloqueActual > v) bloqueActual--;
  cambioBloques();
}

function abrirMenuBloques() {
  if (bloques.length === 0) {
    avisar("Crea un bloque en la pestaña Bloques");
    return;
  }
  const items = bloques.map(b => ({
    nombre: b.nombre,
    mini: miniaturaTextura(biblioteca[indiceTextura(b.textura)])
  }));
  abrirSelector("Bloques del nivel", items, bloqueActual - 1, i => { bloqueActual = i + 1; });
}

// ----- Pestañas -----

function rectTab(i) {
  return { x: 8 + i * 118, y: 30, w: 110, h: 34 };
}

function dibujarTabs() {
  const nombres = ["Editor", "Bloques"];
  const activa = estado === "bloques" ? 1 : 0;
  ctx.globalAlpha = (estado === "editor" && panelAbierto) ? 0.4 : 1;
  for (let i = 0; i < 2; i++) {
    const r = rectTab(i);
    ctx.fillStyle = i === activa ? "#b00" : "#2a323b";
    ctx.fillRect(r.x, r.y, r.w, r.h);
    edTexto(nombres[i], r.x + r.w / 2, r.y + r.h / 2, 18, "center", "white");
  }
  ctx.globalAlpha = 1;
}

function rectBotonBloque() {
  return { x: 8, y: edAreaAlto() - 46, w: 200, h: 40 };
}

function dibujarBotonBloque() {
  const r = rectBotonBloque();
  ctx.fillStyle = "rgba(0,0,0,0.65)";
  ctx.fillRect(r.x, r.y, r.w, r.h);
  const b = bloques[bloqueActual - 1];
  if (!b) {
    edTexto("Sin bloques", r.x + 12, r.y + r.h / 2, 16, "left", "#ff8a80");
    return;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(miniaturaTextura(biblioteca[indiceTextura(b.textura)]), r.x + 4, r.y + 4, 32, 32);
  edTexto(b.nombre.slice(0, 14), r.x + 44, r.y + r.h / 2, 16, "left", "white");
}

// ----- Pantalla de la pestaña Bloques -----

function rectNuevoBloque() {
  return { x: 250, y: 30, w: 170, h: 34 };
}

function bqRectFila(i) {
  return { x: 12, y: 72 + i * 72 - bqScroll, w: c.width - 24, h: 64 };
}

function bqRectBoton(i, k) {
  const r = bqRectFila(i);
  const inicio = r.x + r.w - 12 - 282;
  return { x: inicio + [0, 100, 200][k], y: r.y + 10, w: [92, 92, 82][k], h: 44 };
}

function bqMaxScroll() {
  return Math.max(0, bloques.length * 72 + 8 - (c.height - 72));
}

function dibujarAvisoGeneral() {
  if (performance.now() < avisoHasta) {
    ctx.font = "18px sans-serif";
    const ancho = ctx.measureText(aviso).width + 28;
    ctx.fillStyle = "rgba(0,0,0,0.8)";
    ctx.fillRect((c.width - ancho) / 2, c.height - 56, ancho, 34);
    edTexto(aviso, c.width / 2, c.height - 39, 18, "center", "white");
  }
}

function dibujarBloques() {
  bqScroll = Math.min(bqScroll, bqMaxScroll());
  ctx.fillStyle = "#0d1014";
  ctx.fillRect(0, 0, c.width, c.height);

  const conteo = contarBloques();
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 72, c.width, c.height - 72);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < bloques.length; i++) {
    const r = bqRectFila(i);
    if (r.y + r.h < 72 || r.y > c.height) continue;
    const b = bloques[i];
    const t = biblioteca[indiceTextura(b.textura)];
    const usos = conteo[i + 1];
    ctx.fillStyle = i + 1 === bloqueActual ? "#26323d" : "#1a2028";
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.drawImage(miniaturaTextura(t), r.x + 8, r.y + 8, 48, 48);
    edTexto(b.nombre, r.x + 68, r.y + 22, 20, "left", "white");
    edTexto(t.nombre + " · " + usos + (usos === 1 ? " casilla" : " casillas") +
            (i + 1 === bloqueActual ? " · en uso" : ""),
            r.x + 68, r.y + 46, 14, "left", "rgba(255,255,255,0.6)");
    const textos = ["Textura", "Nombre", "Borrar"];
    for (let k = 0; k < 3; k++) {
      const bt = bqRectBoton(i, k);
      ctx.fillStyle = "#2a323b";
      ctx.fillRect(bt.x, bt.y, bt.w, bt.h);
      edTexto(textos[k], bt.x + bt.w / 2, bt.y + bt.h / 2, 16, "center", "white");
    }
  }
  ctx.restore();

  ctx.fillStyle = "#0d1014";
  ctx.fillRect(0, 0, c.width, 70);
  edTexto("Bloques de «" + nombreActual() + "»", 12, 14, 14, "left", "rgba(255,255,255,0.7)");
  dibujarTabs();
  const nb = rectNuevoBloque();
  ctx.fillStyle = "#2a323b";
  ctx.fillRect(nb.x, nb.y, nb.w, nb.h);
  edTexto("+ Nuevo bloque", nb.x + nb.w / 2, nb.y + nb.h / 2, 18, "center", "white");

  if (bloques.length === 0) {
    edTexto("Este nivel aún no tiene bloques.", c.width / 2, c.height / 2 - 6, 20, "center", "white");
    edTexto("Toca «+ Nuevo bloque» para crear el primero.", c.width / 2, c.height / 2 + 24, 16, "center", "rgba(255,255,255,0.6)");
  }

  dibujarAvisoGeneral();
  dibujarBotonSup("Volver");
  if (selector) dibujarSelector();
}

function bqTap(x, y) {
  if (dentro(x, y, rectTab(0))) {
    irA("editor");
    return;
  }
  if (dentro(x, y, rectTab(1))) return;
  if (dentro(x, y, rectNuevoBloque())) {
    nuevoBloque();
    return;
  }
  if (y < 72) return;
  for (let i = 0; i < bloques.length; i++) {
    if (!dentro(x, y, bqRectFila(i))) continue;
    if (dentro(x, y, bqRectBoton(i, 0))) cambiarTexturaBloque(i);
    else if (dentro(x, y, bqRectBoton(i, 1))) renombrarBloque(i);
    else if (dentro(x, y, bqRectBoton(i, 2))) borrarBloque(i);
    else bloqueActual = i + 1;
    return;
  }
}

c.addEventListener("pointerdown", e => {
  if (estado !== "bloques" || performance.now() - bqEntroEn < 300) return;
  if (selector) {
    selToque = { x: e.clientX, y: e.clientY, id: e.pointerId, scroll: selector.scroll, movido: false };
    bqToque = null;
    return;
  }
  bqToque = { x: e.clientX, y: e.clientY, id: e.pointerId, scroll: bqScroll, movido: false };
});

c.addEventListener("pointermove", e => {
  if (estado !== "bloques" || !bqToque || e.pointerId !== bqToque.id) return;
  const dy = e.clientY - bqToque.y;
  if (!bqToque.movido && Math.abs(dy) > 8) bqToque.movido = true;
  if (bqToque.movido) bqScroll = Math.max(0, Math.min(bqMaxScroll(), bqToque.scroll - dy));
});

function bqSoltar(e) {
  if (estado !== "bloques" || !bqToque || e.pointerId !== bqToque.id) return;
  const t = bqToque;
  bqToque = null;
  if (e.type === "pointerup" && !t.movido) bqTap(e.clientX, e.clientY);
}
c.addEventListener("pointerup", bqSoltar);
c.addEventListener("pointercancel", bqSoltar);

c.addEventListener("wheel", e => {
  if (estado !== "bloques" || selector) return;
  e.preventDefault();
  bqScroll = Math.max(0, Math.min(bqMaxScroll(), bqScroll + e.deltaY));
}, { passive: false });

// ----- Conexión con el editor -----

edBotonEn = (function (base) {
  return function (x, y) {
    if (!selector && !panelAbierto) {
      if (dentro(x, y, rectTab(0))) return "tab:0";
      if (dentro(x, y, rectTab(1))) return "tab:1";
      if (herramienta === "bloque" && dentro(x, y, rectBotonBloque())) return "bq";
    }
    return base(x, y);
  };
})(edBotonEn);

ejecutarBoton = (function (base) {
  return function (id) {
    if (id === "tab:0") return;
    if (id === "tab:1") {
      irA("bloques");
      return;
    }
    if (id === "bq") {
      abrirMenuBloques();
      return;
    }
    base(id);
    if (id === "b:bloque") abrirMenuBloques();
  };
})(ejecutarBoton);

dibujarPantallaVacia = (function (base) {
  return function () {
    if (estado === "bloques") {
      dibujarBloques();
      return;
    }
    if (estado !== "editor") {
      base();
      return;
    }
    const abierto = selector;
    selector = null;
    base();
    dibujarTabs();
    if (herramienta === "bloque" && !panelAbierto) dibujarBotonBloque();
    selector = abierto;
    if (selector) dibujarSelector();
  };
})(dibujarPantallaVacia);

irA = (function (base) {
  return function (nuevo) {
    if (nuevo === "bloques") {
      volverA = "niveles";
      if (estado !== "bloques") {
        bqEntroEn = performance.now();
        bqToque = null;
        bqScroll = 0;
      }
    }
    base(nuevo);
  };
})(irA);

// Volver a cargar el nivel activo, ahora con bloques
(function () {
  let id = nivelActual;
  if (!id) {
    try { id = localStorage.getItem(NV_ACTIVO); } catch (err) {}
  }
  if (!nivelesLista.some(e => e.id === id)) id = nivelesLista.length ? nivelesLista[0].id : null;
  const obj = id ? leerNivel(id) : null;
  if (obj) {
    aplicarNivel(obj);
    nivelActual = id;
    colocarJugador();
  }
})();
