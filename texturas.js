// ===== Biblioteca de texturas (texturas.js) =====
// Se carga ANTES de editor.js.

const biblioteca = [];
let segTex = new Uint16Array(0);
let texturaPared = "ladrillo";

function hash2(a, b) {
  let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function construirMips(base) {
  const mips = [];
  let origen = base;
  for (let m = 0; m < 4; m++) {
    const ts = TEX >> m;
    if (m > 0) origen = reducirMitad(origen, ts << 1);
    const niveles = [];
    for (let n = 0; n < NIVELES; n++) {
      const f = 1 - 0.85 * n / (NIVELES - 1);
      const sombreada = new Uint32Array(ts * ts);
      for (let i = 0; i < ts * ts; i++) {
        const p = origen[i];
        sombreada[i] = rgb((p & 255) * f, ((p >> 8) & 255) * f, ((p >> 16) & 255) * f);
      }
      niveles.push(sombreada);
    }
    mips.push(niveles);
  }
  return mips;
}

function agregarTextura(id, nombre, pix, generada) {
  biblioteca.push({ id: id, nombre: nombre, pix: pix, mips: construirMips(pix), generada: generada, mini: null });
}

function indiceTextura(id) {
  const i = biblioteca.findIndex(t => t.id === id);
  return i >= 0 ? i : 0;
}

function miniaturaTextura(t) {
  if (!t.mini) {
    const m = document.createElement("canvas");
    m.width = TEX;
    m.height = TEX;
    const imagenMini = new ImageData(new Uint8ClampedArray(t.pix.buffer.slice(0)), TEX, TEX);
    m.getContext("2d").putImageData(imagenMini, 0, 0);
    t.mini = m;
  }
  return t.mini;
}

function generarPix(f) {
  const pix = new Uint32Array(TEX * TEX);
  const cl = v => Math.max(0, Math.min(255, v));
  for (let y = 0; y < TEX; y++) {
    for (let x = 0; x < TEX; x++) {
      const col = f(x, y);
      pix[y * TEX + x] = rgb(cl(col[0]), cl(col[1]), cl(col[2]));
    }
  }
  return pix;
}

agregarTextura("ladrillo", "Ladrillo", generarPix((x, y) => {
  const fila = y >> 3;
  const dx = (x + (fila % 2 ? 8 : 0)) % 64;
  if ((y & 7) === 0 || (dx & 15) === 0) return [203, 187, 168];
  const v = 120 + hash2(fila, dx >> 4) * 40 + (hash2(x, y) - 0.5) * 10;
  return [v, 55, 40];
}), true);

agregarTextura("piedra", "Piedra", generarPix((x, y) => {
  const fila = y >> 4;
  const dx = (x + (fila % 2 ? 16 : 0)) % 64;
  if ((y & 15) === 0 || (dx & 31) === 0) return [55, 55, 60];
  const g = 125 + hash2(fila, dx >> 5) * 35 + (hash2(x, y) - 0.5) * 26;
  return [g, g, g + 8];
}), true);

agregarTextura("metal", "Metal", generarPix((x, y) => {
  const px = x & 31;
  const py = y & 31;
  let v = 110 + (hash2(x, y) - 0.5) * 12;
  if (px < 2 || py < 2) v += 45;
  if (px > 29 || py > 29) v -= 45;
  if ((px === 4 || px === 27) && (py === 4 || py === 27)) v = 200;
  return [v * 0.85, v * 0.95, v * 1.1];
}), true);

agregarTextura("madera", "Madera", generarPix((x, y) => {
  const tabla = x >> 4;
  if ((x & 15) === 0) return [45, 28, 14];
  const v = 130 + hash2(tabla, 7) * 35 + Math.sin(y * 0.45 + tabla * 3) * 9 + (hash2(x, y) - 0.5) * 8;
  return [v, v * 0.66, v * 0.36];
}), true);

agregarTextura("cuadros", "Cuadros", generarPix((x, y) => {
  const claro = ((x >> 4) + (y >> 4)) % 2 === 0;
  const r = (hash2(x, y) - 0.5) * 10;
  return claro ? [215 + r, 215 + r, 225 + r] : [40 + r, 70 + r, 140 + r];
}), true);

// Qué textura usa cada tipo de bloque de la cuadrícula (por ahora, siempre la primera)
function texturaDeCelda(valor) {
  return 0;
}

// Sustituye a la versión de index.html: ahora cada segmento lleva su textura
function construirSegmentos() {
  const lista = [];
  const filas = mapa.length;
  const cols = mapa[0].length;
  const celda = (f, c2) => (f >= 0 && f < filas && c2 >= 0 && c2 < cols) ? mapa[f][c2] : -1;

  for (let y = 0; y <= filas; y++) {
    let iniA = -1;
    let claveA = 0;
    let iniB = -1;
    let claveB = 0;
    for (let col = 0; col <= cols; col++) {
      const abajo = celda(y, col);
      const arriba = celda(y - 1, col);
      const claveUp = (abajo > 0 && arriba === 0) ? abajo : 0;
      const claveDown = (arriba > 0 && abajo === 0) ? arriba : 0;
      if (iniA >= 0 && claveUp !== claveA) {
        lista.push([col, y, iniA, y, texturaDeCelda(claveA)]);
        iniA = -1;
      }
      if (iniA < 0 && claveUp > 0) {
        iniA = col;
        claveA = claveUp;
      }
      if (iniB >= 0 && claveDown !== claveB) {
        lista.push([iniB, y, col, y, texturaDeCelda(claveB)]);
        iniB = -1;
      }
      if (iniB < 0 && claveDown > 0) {
        iniB = col;
        claveB = claveDown;
      }
    }
  }

  for (let x = 0; x <= cols; x++) {
    let iniA = -1;
    let claveA = 0;
    let iniB = -1;
    let claveB = 0;
    for (let f = 0; f <= filas; f++) {
      const der = celda(f, x);
      const izq = celda(f, x - 1);
      const claveIzq = (der > 0 && izq === 0) ? der : 0;
      const claveDer = (izq > 0 && der === 0) ? izq : 0;
      if (iniA >= 0 && claveIzq !== claveA) {
        lista.push([x, iniA, x, f, texturaDeCelda(claveA)]);
        iniA = -1;
      }
      if (iniA < 0 && claveIzq > 0) {
        iniA = f;
        claveA = claveIzq;
      }
      if (iniB >= 0 && claveDer !== claveB) {
        lista.push([x, f, x, iniB, texturaDeCelda(claveB)]);
        iniB = -1;
      }
      if (iniB < 0 && claveDer > 0) {
        iniB = f;
        claveB = claveDer;
      }
    }
  }

  for (const p of paredesLibres) {
    const antes = lista.length;
    agregarPared(lista, p[0], p[1], p[2], p[3], p[4]);
    const t = indiceTextura(p[5]);
    for (let i = antes; i < lista.length; i++) lista[i].push(t);
  }

  nSegs = lista.length;
  segs = new Float32Array(nSegs * 6);
  segTex = new Uint16Array(nSegs);
  for (let i = 0; i < nSegs; i++) {
    const s = lista[i];
    const largo = Math.hypot(s[2] - s[0], s[3] - s[1]);
    segs[i * 6] = s[0];
    segs[i * 6 + 1] = s[1];
    segs[i * 6 + 2] = s[2];
    segs[i * 6 + 3] = s[3];
    segs[i * 6 + 4] = largo;
    segs[i * 6 + 5] = 0.7 + 0.3 * Math.abs(s[3] - s[1]) / largo;
    segTex[i] = s[4];
  }
}

construirSegmentos();
