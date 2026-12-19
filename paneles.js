// ===== Paneles del editor (paneles.js) =====
// Se carga DESPUÉS de editor.js y niveles.js.

// Acepta paredes con textura (un sexto dato de texto)
const validarBase = validarNivel;
validarNivel = function (n) {
  if (n && Array.isArray(n.paredes)) {
    for (const p of n.paredes) {
      if (Array.isArray(p) && p.length === 6 && (typeof p[5] !== "string" || p[5].length > 40)) {
        return "textura de pared incorrecta";
      }
    }
    const copia = Object.assign({}, n, {
      paredes: n.paredes.map(p => Array.isArray(p) ? p.slice(0, 5) : p)
    });
    return validarBase(copia);
  }
  return validarBase(n);
};

// ----- Menú de selección (con miniaturas) -----

let selector = null;
let selToque = null;

function abrirSelector(titulo, items, elegido, alElegir) {
  selector = { titulo: titulo, items: items, elegido: elegido, alElegir: alElegir, scroll: 0 };
  selToque = null;
}

function selRect() {
  const w = Math.min(c.width - 24, 540);
  const h = Math.min(c.height - 24, 320);
  return { x: (c.width - w) / 2, y: (c.height - h) / 2, w: w, h: h };
}

function selRectCerrar() {
  const p = selRect();
  return { x: p.x + p.w - 112, y: p.y + 6, w: 100, h: 36 };
}

function selAreaLista() {
  const p = selRect();
  return { x: p.x + 8, y: p.y + 50, w: p.w - 16, h: p.h - 58 };
}

function selColumnas() {
  return Math.max(1, Math.floor(selAreaLista().w / 96));
}

function selRectItem(i) {
  const a = selAreaLista();
  const cols = selColumnas();
  const ancho = a.w / cols;
  return { x: a.x + (i % cols) * ancho, y: a.y + Math.floor(i / cols) * 100 - selector.scroll, w: ancho, h: 96 };
}

function selMaxScroll() {
  const filas = Math.ceil(selector.items.length / selColumnas());
  return Math.max(0, filas * 100 - selAreaLista().h);
}

function dibujarSelector() {
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(0, 0, c.width, c.height);
  const p = selRect();
  ctx.fillStyle = "#1a2028";
  ctx.fillRect(p.x, p.y, p.w, p.h);
  edTexto(selector.titulo, p.x + 16, p.y + 24, 22, "left", "white");
  const cerrar = selRectCerrar();
  ctx.fillStyle = "#2a323b";
  ctx.fillRect(cerrar.x, cerrar.y, cerrar.w, cerrar.h);
  edTexto("Cerrar", cerrar.x + cerrar.w / 2, cerrar.y + cerrar.h / 2, 18, "center", "white");

  const a = selAreaLista();
  selector.scroll = Math.min(selector.scroll, selMaxScroll());
  ctx.save();
  ctx.beginPath();
  ctx.rect(a.x, a.y, a.w, a.h);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < selector.items.length; i++) {
    const r = selRectItem(i);
    if (r.y + r.h < a.y || r.y > a.y + a.h) continue;
    const it = selector.items[i];
    if (i === selector.elegido) {
      ctx.fillStyle = "#b00";
      ctx.fillRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
    }
    ctx.drawImage(it.mini, r.x + (r.w - 64) / 2, r.y + 8, 64, 64);
    edTexto(it.nombre.slice(0, 12), r.x + r.w / 2, r.y + 82, 14, "center", "white");
  }
  ctx.restore();
}

c.addEventListener("pointerdown", e => {
  if (estado !== "editor" || !selector) return;
  selToque = { x: e.clientX, y: e.clientY, id: e.pointerId, scroll: selector.scroll, movido: false };
});

c.addEventListener("pointermove", e => {
  if (!selector || !selToque || e.pointerId !== selToque.id) return;
  const dy = e.clientY - selToque.y;
  if (!selToque.movido && Math.abs(dy) > 8) selToque.movido = true;
  if (selToque.movido) {
    selector.scroll = Math.max(0, Math.min(selMaxScroll(), selToque.scroll - dy));
  }
});

function selSoltar(e) {
  if (!selector || !selToque || e.pointerId !== selToque.id) return;
  const t = selToque;
  selToque = null;
  if (e.type !== "pointerup" || t.movido) return;
  const x = e.clientX;
  const y = e.clientY;
  if (dentro(x, y, selRectCerrar())) {
    selector = null;
    return;
  }
  if (dentro(x, y, selAreaLista())) {
    for (let i = 0; i < selector.items.length; i++) {
      if (dentro(x, y, selRectItem(i))) {
        const alElegir = selector.alElegir;
        selector = null;
        alElegir(i);
        return;
      }
    }
    return;
  }
  if (!dentro(x, y, selRect())) selector = null;
}
c.addEventListener("pointerup", selSoltar);
c.addEventListener("pointercancel", selSoltar);

c.addEventListener("wheel", e => {
  if (!selector) return;
  e.preventDefault();
  selector.scroll = Math.max(0, Math.min(selMaxScroll(), selector.scroll + e.deltaY));
}, { passive: false });

// ----- Textura de las paredes -----

function edRectTextura() {
  return { x: 236, y: edAreaAlto() - 46, w: 150, h: 40 };
}

function dibujarBotonTextura() {
  const r = edRectTextura();
  const t = biblioteca[indiceTextura(texturaPared)];
  ctx.fillStyle = "rgba(0,0,0,0.65)";
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(miniaturaTextura(t), r.x + 4, r.y + 4, 32, 32);
  edTexto(t.nombre.slice(0, 10), r.x + 42, r.y + r.h / 2, 16, "left", "white");
}

function abrirMenuTexturas() {
  const items = biblioteca.map(t => ({ nombre: t.nombre, mini: miniaturaTextura(t) }));
  abrirSelector("Textura de la pared", items, indiceTextura(texturaPared), i => {
    texturaPared = biblioteca[i].id;
  });
}

// ----- Conexión con el editor -----

const edBotonEnBase = edBotonEn;
edBotonEn = function (x, y) {
  if (selector) return "sel";
  if (herramienta === "pared" && !panelAbierto && dentro(x, y, edRectTextura())) return "tx";
  return edBotonEnBase(x, y);
};

const ejecutarBotonBase = ejecutarBoton;
ejecutarBoton = function (id) {
  if (id === "sel") return;
  if (id === "tx") {
    abrirMenuTexturas();
    return;
  }
  ejecutarBotonBase(id);
  if (id === "b:pared") abrirMenuTexturas();
};

const dibujarPrevio = dibujarPantallaVacia;
dibujarPantallaVacia = function () {
  dibujarPrevio();
  if (estado !== "editor") return;
  if (herramienta === "pared" && !panelAbierto) dibujarBotonTextura();
  if (selector) dibujarSelector();
};

const irAAntes = irA;
irA = function (nuevo) {
  selector = null;
  irAAntes(nuevo);
};
