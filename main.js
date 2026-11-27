(() => {
  'use strict';

  // ── Mundo, en milímetros. Origen: centro del disco; y hacia abajo. ──
  const R = 300;                                   // radio del disco
  const RPM = [0.5, 1, 2, 3, 4, 6, 8, 12, 16];     // velocidades posibles (vueltas por minuto)
  const CAM = { x: -110, y: -292, w: 220, h: 280 }; // lo que ve la cámara
  const MM_PX = 1.5;                               // resolución de la cámara: mm por píxel
  const LINEA_X = -CAM.x / MM_PX;                  // caja de música: columna de la cámara sobre la línea de lectura (x = 0)
  const CW = Math.round(CAM.w / MM_PX);
  const CH = Math.round(CAM.h / MM_PX);
  const P = CW * CH;
  const N = 256;                                   // direcciones medidas por objeto
  const AREA_MIN = 30;                             // píxeles mínimos para ser objeto
  const TAM_INICIAL = 90;                          // mm, lado mayor al soltar un objeto sin medida en assets/medidas.json
  const MAX_DISCOS = 4;
  const TAU = Math.PI * 2;

  const COL = {
    fondo: '#ecebe7',
    disco: '#8f8e89',
    anillo: '#9d9c97',
    tinta: '#1d1d1b',
    tenue: 'rgba(29,29,27,.28)',
    acento: '#e5482b',
  };

  const $ = s => document.querySelector(s);
  const bandeja = $('#bandeja'), soltar = $('#soltar'), archivo = $('#archivo');
  const contenedor = $('#escenario'), discosEl = $('#discos'), vista = $('#vista'), osc = $('#osc'), datos = $('#datos');
  const menos = $('#menos'), mas = $('#mas'), rpm = $('#rpm'), pausa = $('#pausa');
  const ajustes = $('#ajustes'), controles = $('#controles');
  const selEscala = $('#escala'), selTonica = $('#tonica'), selPreset = $('#preset'), aviso = $('#aviso');
  const archivoPreset = $('#archivoPreset'), otroDisco = $('#otroDisco');
  const selAfinacion = $('#afinacion'), valAfinacion = $('#afinacionValor');
  const vctx = vista.getContext('2d');
  const octx = osc.getContext('2d');

  // La "cámara": un canvas chico donde se dibuja solo el marco que ve. Cada disco tiene su cámara,
  // en el mismo lugar; se usa este canvas por turnos.
  const cam = document.createElement('canvas');
  cam.width = CW; cam.height = CH;
  const cctx = cam.getContext('2d', { willReadFrequently: true });
  // Reducción de alta calidad, como el leve desenfoque de un lente: sin ella, los objetos delgados
  // (un fósforo queda en ~7 px) parpadean de área según su posición y cambian de nota.
  cctx.imageSmoothingEnabled = true;
  cctx.imageSmoothingQuality = 'high';

  const capa = document.createElement('canvas');
  capa.width = CW; capa.height = CH;
  const kctx = capa.getContext('2d');
  const capaImg = kctx.createImageData(CW, CH);

  const mascara = new Uint8Array(P);
  const etiquetas = new Int32Array(P);
  const pila = new Int32Array(P);

  // ── Discos ──
  // Cada disco tiene sus objetos, su giro, su velocidad, su modo y su escala. Los controles de abajo,
  // la vista de la cámara y los datos se refieren al disco elegido.
  const discos = [];
  let actual = null;
  let zoom = 1;            // px CSS por mm, igual para todos los discos
  let dpr = 1, tPrev = performance.now(), cuadroN = 0;
  let arrastre = null, sigId = 1, sigNota = 1;

  function crearDisco(base) {
    const el = document.createElement('div');
    el.className = 'disco';
    el.innerHTML = `
      <canvas></canvas>
      <div class="pie">
        <span class="titulo"></span>
        <button type="button" class="silenciar" title="Silenciar este disco">silenciar</button>
        <button type="button" class="quitar" title="Quitar este disco">×</button>
      </div>`;
    const canvas = el.querySelector('canvas');
    const D = {
      el, canvas, ctx: canvas.getContext('2d'), titulo: el.querySelector('.titulo'),
      objetos: [], angulo: base ? base.angulo : 0, girando: true, marcha: base ? base.marcha : RPM.indexOf(2),
      modo: base ? base.modo : 'dron', escala: base ? base.escala : 'pentatónica', tonica: base ? base.tonica : 0,
      afinacion: base ? base.afinacion : 0.6, preset: '', silencio: false,
      previas: [], posPrevias: new Map(), historial: new Map(), votos: new Map(), destellos: [], manchas: [],
    };
    escucharDisco(D);
    el.querySelector('.titulo').addEventListener('click', () => elegir(D));
    el.querySelector('.silenciar').addEventListener('click', () => silenciar(D, !D.silencio));
    el.querySelector('.quitar').addEventListener('click', () => quitarDisco(D));
    discosEl.append(el);
    discos.push(D);
    discosEl.classList.toggle('uno', discos.length === 1);
    otroDisco.disabled = discos.length >= MAX_DISCOS;
    return D;
  }

  function quitarDisco(D, forzar) {
    if (!forzar && discos.length === 1) return;
    callar(D);
    D.el.remove();
    discos.splice(discos.indexOf(D), 1);
    if (arrastre && arrastre.D === D) arrastre = null;
    discosEl.classList.toggle('uno', discos.length === 1);
    otroDisco.disabled = discos.length >= MAX_DISCOS;
    if (actual === D && discos.length) elegir(discos[0]);
    ajustar();
  }

  // Apaga la voz de una mancha en los dos motores (drones y caja de música; voces figurativas).
  function apagar(id) {
    if (nodo) nodo.port.postMessage({ t: 'off', id });
    if (nodoFig) nodoFig.port.postMessage({ t: 'off', id });
  }

  function callar(D) {
    for (const p of D.previas) apagar(p.id);
    for (const a of D.anclas || []) apagar(a.id);
    D.anclas = [];
  }

  function silenciar(D, si) {
    D.silencio = si;
    if (si) callar(D);
    D.el.classList.toggle('silenciado', si);
    D.el.querySelector('.silenciar').textContent = si ? 'silenciado' : 'silenciar';
  }

  function elegir(D) {
    actual = D;
    for (const o of discos) o.el.classList.toggle('elegido', o === D && discos.length > 1);
    mostrarControles();
  }

  // Los controles de abajo muestran el estado del disco elegido.
  function mostrarControles() {
    const D = actual;
    mostrarVelocidad();
    document.body.classList.toggle('caja', D.modo !== 'dron');            // escala y tónica: caja y figurativo
    document.body.classList.toggle('figurativo', D.modo === 'figurativo');
    selAfinacion.value = Math.round(D.afinacion * 100);
    valAfinacion.textContent = selAfinacion.value;
    for (const b of document.querySelectorAll('#modo button')) b.classList.toggle('elegido', b.dataset.modo === D.modo);
    selEscala.value = D.escala;
    selTonica.value = D.tonica;
    selPreset.value = presetDe(D.preset) ? D.preset : '';
  }

  function escribirPie(D, i) {
    const escala = `${Reglas.NOTAS[D.tonica]} ${D.escala}`;
    const modo = D.modo === 'dron' ? 'dron' : D.modo === 'caja' ? escala : `figurativo · ${escala}`;
    const t = `disco ${i + 1} · ${modo} · ${D.girando ? RPM[D.marcha] + ' rpm' : 'en pausa'}`;
    if (D.titulo.textContent !== t) D.titulo.textContent = t;
  }

  // ── Escena ──
  function medidas(o) {
    const iw = o.img.naturalWidth || 1, ih = o.img.naturalHeight || 1;
    const k = o.tam / Math.max(iw, ih);
    return { w: iw * k, h: ih * k };
  }

  function centroObjeto(o, ang) {
    const a = o.th + ang;
    return { x: o.r * Math.cos(a), y: o.r * Math.sin(a) };
  }

  // Sombra paralela solo en la vista del disco (la cámara no la ve, así no altera la medición).
  // La luz está fija: la sombra cae siempre hacia abajo a la derecha aunque el disco gire.
  // Las medidas de sombra van en píxeles del dispositivo; pxmm convierte desde milímetros.
  function dibujarObjeto(ctx, o, ang, pxmm) {
    if (!o.img.naturalWidth) return;
    const c = centroObjeto(o, ang), { w, h } = medidas(o);
    ctx.save();
    if (pxmm) {
      ctx.shadowColor = 'rgba(20, 20, 18, .35)';
      ctx.shadowBlur = 5 * pxmm;
      ctx.shadowOffsetX = 2 * pxmm;
      ctx.shadowOffsetY = 3 * pxmm;
    }
    ctx.translate(c.x, c.y);
    ctx.rotate(o.rot + ang);
    ctx.drawImage(o.img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  function dibujarEscena(ctx, D, pxmm) {
    ctx.fillStyle = COL.disco;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = COL.anillo;
    ctx.lineWidth = 1.2;
    for (let r = 50; r < R; r += 50) {
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
    }
    ctx.fillStyle = COL.anillo;
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill();
    if (D) for (const o of D.objetos) dibujarObjeto(ctx, o, D.angulo, pxmm);
  }

  // Dibuja en la cámara el marco tal como lo ve, sin ajustes, y devuelve la imagen. Sin disco: el disco vacío.
  function pintarCamara(D) {
    cctx.setTransform(1, 0, 0, 1, 0, 0);
    cctx.fillStyle = COL.fondo;
    cctx.fillRect(0, 0, CW, CH);
    cctx.setTransform(1 / MM_PX, 0, 0, 1 / MM_PX, -CAM.x / MM_PX, -CAM.y / MM_PX);
    dibujarEscena(cctx, D);
    return cctx.getImageData(0, 0, CW, CH);
  }

  // ── Ajustes de la cámara (las perillas) ──
  // Se aplican a la imagen antes de analizarla, como lo haría el sensor y el procesador de una cámara.
  const AJUSTES = [
    { id: 'brillo',      nombre: 'brillo',      min: -100, max: 100, ini: 0,   ayuda: 'Suma o resta luz a toda la imagen' },
    { id: 'contraste',   nombre: 'contraste',   min: -100, max: 100, ini: 0,   ayuda: 'Separa o junta los claros y los oscuros' },
    { id: 'saturacion',  nombre: 'saturación',  min: 0,    max: 200, ini: 100, unidad: '%', ayuda: 'Intensidad del color; 0 es blanco y negro' },
    { id: 'temperatura', nombre: 'temperatura', min: -100, max: 100, ini: 0,   ayuda: 'Balance de blancos: frío (azul) a cálido (naranjo)' },
    { id: 'matiz',       nombre: 'matiz',       min: -180, max: 180, ini: 0,   unidad: '°', ayuda: 'Gira todos los colores en la rueda' },
    { id: 'desenfoque',  nombre: 'desenfoque',  min: 0,    max: 6,   ini: 0,   unidad: 'px', decimales: 1, ayuda: 'Fuera de foco: bordes blandos' },
    { id: 'ruido',       nombre: 'ruido',       min: 0,    max: 100, ini: 0,   ayuda: 'Grano del sensor, distinto en cada cuadro' },
    { id: 'umbral',      nombre: 'umbral',      min: 10,   max: 250, ini: 60,  ayuda: 'Cuánto debe diferir un píxel del disco vacío para ser objeto' },
  ];
  const aj = {};
  for (const a of AJUSTES) aj[a.id] = a.ini;

  // Saturación y matiz juntos, como una matriz de color (la misma de los filtros CSS).
  let matriz = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  function actualizarMatriz() {
    const s = aj.saturacion / 100, t = aj.matiz * Math.PI / 180, c = Math.cos(t), n = Math.sin(t);
    const S = [
      0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s,
      0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s,
      0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s,
    ];
    const H = [
      0.213 + 0.787 * c - 0.213 * n, 0.715 - 0.715 * c - 0.715 * n, 0.072 - 0.072 * c + 0.928 * n,
      0.213 - 0.213 * c + 0.143 * n, 0.715 + 0.285 * c + 0.140 * n, 0.072 - 0.072 * c - 0.283 * n,
      0.213 - 0.213 * c - 0.787 * n, 0.715 - 0.715 * c + 0.715 * n, 0.072 + 0.928 * c + 0.072 * n,
    ];
    for (let f = 0; f < 3; f++) for (let k = 0; k < 3; k++) {
      matriz[f * 3 + k] = S[f * 3] * H[k] + S[f * 3 + 1] * H[3 + k] + S[f * 3 + 2] * H[6 + k];
    }
  }

  // Desenfoque: promedio con los vecinos, primero en horizontal y luego en vertical.
  const tmp = new Float32Array(P * 3);
  function desenfocar(d, radio) {
    const ri = Math.floor(radio), fr = radio - ri, norma = 1 / (2 * ri + 1 + 2 * fr);
    const cx = x => x < 0 ? 0 : x >= CW ? CW - 1 : x;
    const cy = y => y < 0 ? 0 : y >= CH ? CH - 1 : y;
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) for (let c = 0; c < 3; c++) {
      let s = 0;
      for (let k = -ri; k <= ri; k++) s += d[(y * CW + cx(x + k)) * 4 + c];
      if (fr) s += fr * (d[(y * CW + cx(x - ri - 1)) * 4 + c] + d[(y * CW + cx(x + ri + 1)) * 4 + c]);
      tmp[(y * CW + x) * 3 + c] = s * norma;
    }
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) for (let c = 0; c < 3; c++) {
      let s = 0;
      for (let k = -ri; k <= ri; k++) s += tmp[(cy(y + k) * CW + x) * 3 + c];
      if (fr) s += fr * (tmp[(cy(y - ri - 1) * CW + x) * 3 + c] + tmp[(cy(y + ri + 1) * CW + x) * 3 + c]);
      d[(y * CW + x) * 4 + c] = s * norma;
    }
  }

  // Revela la imagen cruda con los ajustes. El ruido solo va en la imagen en vivo, no en el fondo de referencia.
  function revelar(d, conRuido) {
    if (aj.desenfoque > 0) desenfocar(d, aj.desenfoque);
    const t = aj.temperatura / 250, kr = 1 + t, kb = 1 - t;
    const br = aj.brillo * 1.28, ct = 4 ** (aj.contraste / 100), M = matriz;
    const amp = conRuido ? aj.ruido * 0.8 : 0;
    for (let j = 0; j < P * 4; j += 4) {
      const r = d[j] * kr, g = d[j + 1], b = d[j + 2] * kb;
      const n = amp ? (Math.random() + Math.random() - 1) * amp : 0;
      d[j]     = (M[0] * r + M[1] * g + M[2] * b + br - 128) * ct + 128 + n;
      d[j + 1] = (M[3] * r + M[4] * g + M[5] * b + br - 128) * ct + 128 + n;
      d[j + 2] = (M[6] * r + M[7] * g + M[8] * b + br - 128) * ct + 128 + n;
    }
  }

  // El disco vacío: como sus anillos son concéntricos, se ve igual en cualquier ángulo (y en cualquier disco).
  // Se vuelve a revelar con los mismos ajustes cada vez que cambian (como recalibrar la cámara).
  const fondoCrudo = pintarCamara(null).data.slice();
  let fondo = fondoCrudo, fondoSucio = true;

  // ── Análisis de la cámara ──
  function prepararFondo() {
    if (!fondoSucio) return;
    fondo = fondoCrudo.slice();
    revelar(fondo, false);
    fondoSucio = false;
    huellasSucias = true;               // con otros ajustes de cámara, las huellas también cambian
  }

  function analizar(D) {
    prepararFondo();
    const imagen = pintarCamara(D), d = imagen.data;
    revelar(d, true);
    cctx.putImageData(imagen, 0, 0);   // la vista de la cámara muestra la imagen ya revelada

    // 1. Resta de fondo: lo que difiere del disco vacío es un objeto.
    for (let i = 0, j = 0; i < P; i++, j += 4) {
      const dif = Math.abs(d[j] - fondo[j]) + Math.abs(d[j + 1] - fondo[j + 1]) + Math.abs(d[j + 2] - fondo[j + 2]);
      mascara[i] = dif > aj.umbral ? 1 : 0;
    }

    // 2. Separar manchas conectadas.
    etiquetas.fill(0);
    const manchas = [];
    let id = 0;
    for (let i = 0; i < P; i++) {
      if (!mascara[i] || etiquetas[i]) continue;
      id++;
      const px = [];
      let tope = 0;
      pila[tope++] = i;
      etiquetas[i] = id;
      while (tope) {
        const k = pila[--tope];
        px.push(k);
        const x = k % CW;
        if (x > 0 && mascara[k - 1] && !etiquetas[k - 1]) { etiquetas[k - 1] = id; pila[tope++] = k - 1; }
        if (x < CW - 1 && mascara[k + 1] && !etiquetas[k + 1]) { etiquetas[k + 1] = id; pila[tope++] = k + 1; }
        if (k >= CW && mascara[k - CW] && !etiquetas[k - CW]) { etiquetas[k - CW] = id; pila[tope++] = k - CW; }
        if (k < P - CW && mascara[k + CW] && !etiquetas[k + CW]) { etiquetas[k + CW] = id; pila[tope++] = k + CW; }
      }
      if (px.length >= AREA_MIN) manchas.push(medir(px, d));
    }

    seguir(D, manchas);

    // La cámara "mira un rato": el tamaño que decide la nota es la mediana de los últimos cuadros
    // en que el objeto se vio entero. Así un objeto delgado no cambia de nota por un píxel de más o de menos.
    const hist = new Map();
    for (const m of manchas) {
      const h = (D.historial.get(m.id) || []).slice(-14);
      if (!m.borde) h.push(m.diametro);
      hist.set(m.id, h);
      m.diametroLectura = h.length ? [...h].sort((a, b) => a - b)[h.length >> 1] : m.diametro;
    }
    D.historial = hist;

    // Figurativo: un pedacito suelto junto a una mancha mucho mayor es parte de ella (la concha, que la cámara
    // ve partida); no suena por su cuenta.
    if (D.modo === 'figurativo') {
      for (const m of manchas) {
        for (const g of manchas) {
          if (g === m || m.area > 0.15 * g.area) continue;
          // dentro de la silueta de la grande: su borde, en la dirección del pedacito, más 3 px
          const dx = m.cx - g.cx, dy = m.cy - g.cy;
          let k = Math.floor((Math.atan2(dy, dx) + Math.PI) / TAU * N);
          if (k >= N) k = 0;
          if (Math.hypot(dx, dy) < g.radios[k] + 3) { m.satelite = true; break; }
        }
      }
    }
    D.votosNuevos = new Map();
    D.figuras = [];
    for (const m of manchas) {
      m.radio = Math.hypot(CAM.x + m.cx * MM_PX, CAM.y + m.cy * MM_PX);   // distancia del centro al eje del disco, en mm
      traducir(D, m);
    }
    D.votos = D.votosNuevos;
    if (D.modo === 'figurativo') anclarFiguras(D);

    // Caja de música: suena la nota cuando el centro de la mancha cruza la línea de lectura.
    const pos = new Map();
    for (const m of manchas) {
      const antes = D.posPrevias.get(m.id);
      if (D.modo !== 'dron' && antes !== undefined && antes < LINEA_X && m.cx >= LINEA_X) {
        if (D.modo === 'caja') tocarNota(D, m); else tocarFigura(D, m);
      }
      pos.set(m.id, m.cx);
    }
    D.posPrevias = pos;
    return manchas;
  }

  // 3. Medir cada mancha: tamaño, luminosidad, tono y contorno.
  function medir(px, d) {
    let sx = 0, sy = 0, sl = 0, hx = 0, hy = 0, ss = 0, borde = false;
    let sxx = 0, syy = 0, sxy = 0, sl2 = 0;
    for (const k of px) {
      const x = k % CW, y = (k / CW) | 0;
      sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
      const j = k * 4;
      const r = d[j] / 255, g = d[j + 1] / 255, b = d[j + 2] / 255;
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sl += l; sl2 += l * l;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn;
      const s = mx ? c / mx : 0;
      ss += s;
      if (c > 0) {
        let h;
        if (mx === r) h = ((g - b) / c) % 6;
        else if (mx === g) h = (b - r) / c + 2;
        else h = (r - g) / c + 4;
        h *= Math.PI / 3;
        hx += Math.cos(h) * s; hy += Math.sin(h) * s;
      }
      if (x === 0 || y === 0 || x === CW - 1 || y === CH - 1) borde = true;
    }
    const n = px.length;
    const cx = sx / n + 0.5, cy = sy / n + 0.5;

    // Hasta dónde llega el objeto desde su centro, en N direcciones.
    const radios = new Float32Array(N);
    for (const k of px) {
      const dx = (k % CW) + 0.5 - cx, dy = ((k / CW) | 0) + 0.5 - cy;
      let b = Math.floor((Math.atan2(dy, dx) + Math.PI) / TAU * N);
      if (b >= N) b = 0;
      const dist = Math.hypot(dx, dy) + 0.5;
      if (dist > radios[b]) radios[b] = dist;
    }
    rellenar(radios);
    suavizar(radios);

    const sat = ss / n;
    const tono = sat > 0.15 ? (Math.atan2(hy, hx) * 180 / Math.PI + 360) % 360 : null;

    // La huella de la forma: cuán alargado es (ejes de su elipse) y cuánto de esa elipse llena; y su textura.
    const mx = sx / n, my = sy / n;
    const cxx = sxx / n - mx * mx + 1 / 12, cyy = syy / n - my * my + 1 / 12, cxy = sxy / n - mx * my;
    const tr = cxx + cyy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - (cxx * cyy - cxy * cxy)));
    const l1 = tr / 2 + disc, l2 = Math.max(tr / 2 - disc, 1e-6);
    const luz = sl / n;

    return {
      cx, cy, area: n, borde, radios, tono, sat, luz,
      diametro: 2 * Math.sqrt(n / Math.PI) * MM_PX,
      alarg: Math.sqrt(l1 / l2),
      relleno: Math.min(1.2, n / (Math.PI * 4 * Math.sqrt(l1 * l2))),
      textura: Math.sqrt(Math.max(0, sl2 / n - luz * luz)),
    };
  }

  // Direcciones sin medida (objetos chicos): se interpolan entre vecinas.
  function rellenar(a) {
    let primero = -1;
    for (let i = 0; i < N; i++) if (a[i] > 0) { primero = i; break; }
    if (primero < 0) return;
    let prev = primero;
    for (let s = 1; s <= N; s++) {
      const i = (primero + s) % N;
      if (a[i] > 0) {
        const gap = ((i - prev + N) % N) || N;
        for (let g = 1; g < gap; g++) a[(prev + g) % N] = a[prev] + (a[i] - a[prev]) * g / gap;
        prev = i;
      }
    }
  }

  // Promedio con las direcciones vecinas: quita el serrucho de los píxeles.
  function suavizar(a) {
    const b = Float32Array.from(a);
    for (let i = 0; i < N; i++) {
      a[i] = (b[(i - 2 + N) % N] + 2 * b[(i - 1 + N) % N] + 3 * b[i] + 2 * b[(i + 1) % N] + b[(i + 2) % N]) / 9;
    }
  }

  // Seguir cada objeto entre cuadros por cercanía de su centro.
  function seguir(D, manchas) {
    const usadas = new Set();
    for (const m of manchas) {
      let mejor = null, dm = 30;
      for (const p of D.previas) {
        if (usadas.has(p.id)) continue;
        const dd = Math.hypot(p.cx - m.cx, p.cy - m.cy);
        if (dd < dm) { dm = dd; mejor = p; }
      }
      if (mejor) { m.id = mejor.id; usadas.add(mejor.id); }
      else m.id = sigId++;
    }
    for (const p of D.previas) {
      if (!usadas.has(p.id)) apagar(p.id);
    }
    D.previas = manchas;
  }

  // 4. Traducir con las reglas visibles en reglas.js.
  function traducir(D, m) {
    m.frecuencia = Reglas.altura(m.diametro);
    m.volumen = Reglas.volumen(m.luz);
    const color = Reglas.color(m.tono, m.sat);
    m.intervalo = color.intervalo;
    m.mezcla = color.mezcla;
    if (D.modo === 'caja') {
      m.nota = Reglas.nota({ ...m, diametro: m.diametroLectura }, D.escala, D.tonica);   // la nota que tocará al cruzar la línea
      return;
    }
    if (D.modo === 'figurativo') {
      m.nota = Reglas.nota({ ...m, diametro: m.diametroLectura }, D.escala, D.tonica);
      if (m.satelite) return;
      m.voz = clasificar(D, m);
      // Los impulsivos suenan al cruzar la línea; los demás viven mientras la cámara los ve.
      if (!m.voz || IMPULSIVAS.has(m.voz) || D.silencio || !nodoFig) return;
      if (!vozSegura(D, m)) return;                               // la cámara mira un poco antes de decidir
      D.figuras.push(m);                                          // suena después, agrupada (ver anclarFiguras)
      return;
    }
    if (D.silencio || !nodo) return;
    const onda = Reglas.onda(m.radios);
    nodo.port.postMessage({
      t: 'set', id: m.id, x: onda.x, y: onda.y, f: m.frecuencia, g: m.volumen * 0.5,
      r: color.razon, k: color.mezcla * 0.6,
    });
  }

  function tocarNota(D, m) {
    // Un objeto que la cámara ve partido (zonas parecidas al disco) puede cruzar la línea dos veces seguidas:
    // no se repite una nota a la misma altura de la línea dentro de 250 ms.
    const y = CAM.y + m.cy * MM_PX, ahora = performance.now();
    if (D.destellos.some(d => ahora - d.t < 250 && Math.abs(d.y - y) < 20)) return;
    const n = m.nota;
    D.destellos.push({ y, t: ahora, texto: Reglas.nombre(n.midi) });
    if (D.silencio || !nodo) return;
    const onda = Reglas.onda(m.radios);
    nodo.port.postMessage({
      t: 'nota', id: 'n' + sigNota++, x: onda.x, y: onda.y, f: n.frecuencia, g: n.intensidad * 0.5,
      r: n.razon, k: n.mezcla * 0.6, tau: n.resonancia,
    });
  }

  // Lo que una voz figurativa necesita saber del objeto y del disco.
  function parametrosFigura(D, m) {
    const n = m.nota;
    return {
      voz: m.voz, f: n.frecuencia, f2: n.segunda == null ? 0 : n.frecuencia * n.razon, k: n.mezcla,
      luz: m.luz, d: m.diametroLectura, g: n.intensidad, afin: D.afinacion,
      T: D.girando ? 60 / RPM[D.marcha] : 0, semilla: (m.id * 7919) >>> 0,
    };
  }

  // Las voces que viven mientras se ve el objeto no se atan a la mancha (que la cámara puede partir en pedazos
  // que aparecen y desaparecen) sino a un ancla: los pedazos de la misma voz que están juntos son un objeto,
  // y el ancla lo sigue de cuadro en cuadro. Su voz se apaga cuando el objeto deja de verse.
  let sigAncla = 1;
  function anclarFiguras(D) {
    const anclas = D.anclas || (D.anclas = []);
    const grupos = [];
    for (const m of D.figuras.sort((a, b) => b.area - a.area)) {
      if (!grupos.some(g => g.voz === m.voz && Math.hypot(g.cx - m.cx, g.cy - m.cy) < 45)) grupos.push(m);
    }
    const usadas = new Set();
    for (const g of grupos) {
      let a = null, dm = 40;
      for (const x of anclas) {
        const d = Math.hypot(x.cx - g.cx, x.cy - g.cy);
        if (!usadas.has(x) && x.voz === g.voz && d < dm) { dm = d; a = x; }
      }
      if (!a) { a = { id: 'a' + sigAncla++, voz: g.voz }; anclas.push(a); }
      usadas.add(a);
      a.cx = g.cx; a.cy = g.cy; a.visto = cuadroN;
      if (D.silencio || !nodoFig) continue;
      nodoFig.port.postMessage({ t: 'fig', id: a.id, ...parametrosFigura(D, g), pos: g.cx / CW,
        radios: g.voz === 'lapiz' ? radiosNormalizados(g.radios) : null });
    }
    for (let i = anclas.length - 1; i >= 0; i--) {
      if (cuadroN - anclas[i].visto > 6) { apagar(anclas[i].id); anclas.splice(i, 1); }
    }
  }

  function radiosNormalizados(r) {
    let max = 1e-9;
    for (const v of r) max = Math.max(max, v);
    return Float32Array.from(r, v => v / max);
  }

  function tocarFigura(D, m) {
    const y = CAM.y + m.cy * MM_PX, ahora = performance.now();
    if (!m.voz || m.satelite || D.destellos.some(d => ahora - d.t < 250 && Math.abs(d.y - y) < 20)) return;
    D.destellos.push({ y, t: ahora, texto: `${NOMBRE_VOZ[m.voz]} · ${Reglas.nombre(m.nota.midi)}` });
    if (!IMPULSIVAS.has(m.voz) || !vozSegura(D, m) || D.silencio || !nodoFig) return;   // sin certeza, no suena
    nodoFig.port.postMessage({ t: 'golpe', ...parametrosFigura(D, m), semilla: sigNota++ * 2654435761 >>> 0 });
  }

  function fijarModo(D, nuevo) {
    if (nuevo === D.modo) return;
    D.modo = nuevo;
    callar(D);   // cada modo tiene sus voces: se callan las del anterior
    if (D === actual) mostrarControles();
  }

  // ── Reconocimiento: la huella de cada objeto, como la ve la cámara ──
  // No se reconoce por el nombre: cada objeto de la bandeja se pone solo frente a la cámara y se mide su huella
  // (cuán alargado es, cuánto llena su silueta, su luz, su color y su textura; no su tamaño, que es la nota).
  // Cada mancha toma la voz de la huella más parecida; un objeto nuevo suena como el que más se le parece.
  const VOCES_FIG = [[/quemado/, 'quemado'], [/fosforo/, 'fosforo'], [/piedra/, 'piedra'], [/domino/, 'domino'],
    [/reloj/, 'reloj'], [/lapiz/, 'lapiz'], [/concha/, 'concha'], [/cortacarton/, 'cortacarton'], [/cortahilachas/, 'cortahilachas']];
  const NOMBRE_VOZ = { piedra: 'piedra', domino: 'dominó', quemado: 'fósforo quemado', reloj: 'reloj', cortahilachas: 'cortahilachas',
    fosforo: 'fósforo', cortacarton: 'cortacartón', lapiz: 'lápiz', concha: 'concha' };
  const IMPULSIVAS = new Set(['piedra', 'domino', 'quemado']);
  const PESOS_HUELLA = [1 / 0.35, 1 / 0.12, 1 / 0.12, 1 / 0.12, 1 / 0.06];
  let huellas = [], huellasSucias = true;
  const huellaDe = m => [Math.log(m.alarg), m.relleno, m.luz, m.sat, m.textura];

  function calcularHuellas() {
    prepararFondo();
    const nuevas = [];
    for (const img of bandeja.querySelectorAll('img')) {
      const par = VOCES_FIG.find(([re]) => re.test(img.getAttribute('src') || ''));
      if (!par) continue;
      if (!img.complete) return;                       // todavía cargando: se vuelve a intentar en el próximo cuadro
      if (!img.naturalWidth) continue;
      const tam = Math.min(Number(img.dataset.mm) || TAM_INICIAL, 260);
      const solo = { angulo: 0, objetos: [{ img, r: -(CAM.y + CAM.h / 2), th: -Math.PI / 2,
        rot: img.naturalWidth > img.naturalHeight ? Math.PI / 2 : 0, tam }] };   // el lado largo a lo alto del cuadro
      const d = pintarCamara(solo).data;
      revelar(d, false);
      const px = [];
      for (let i = 0, j = 0; i < P; i++, j += 4) {
        if (Math.abs(d[j] - fondo[j]) + Math.abs(d[j + 1] - fondo[j + 1]) + Math.abs(d[j + 2] - fondo[j + 2]) > aj.umbral) px.push(i);
      }
      if (px.length >= AREA_MIN) nuevas.push({ voz: par[1], v: huellaDe(medir(px, d)) });
    }
    huellas = nuevas;
    huellasSucias = false;
  }

  function clasificar(D, m) {
    if (!huellas.length) return null;
    const v = huellaDe(m);
    let mejor = null, dm = Infinity;
    for (const h of huellas) {
      let s = 0;
      for (let i = 0; i < v.length; i++) s += ((v[i] - h.v[i]) * PESOS_HUELLA[i]) ** 2;
      if (s < dm) { dm = s; mejor = h.voz; }
    }
    m.vozDistancia = Math.sqrt(dm);
    // La cámara vota cuadro a cuadro y decide por mayoría de los últimos 15. Solo votan los cuadros en que
    // el objeto se ve entero: a medio entrar, una tajada de piedra parece un fósforo. Los votos con el objeto
    // cortado por el borde solo cuentan para los objetos que nunca caben enteros (un lápiz largo).
    const antes = D.votos.get(m.id) || { enteros: [], borde: [] };
    const votos = { enteros: antes.enteros.slice(-14), borde: antes.borde.slice(-29) };
    // Cortado por el borde pero centrado en el cuadro: es más grande que el cuadro, y vota. Cortado y a un
    // lado: todavía está entrando o ya saliendo, y no vota.
    const centrado = Math.abs(m.cx - CW / 2) < CW * 0.3;
    // Entero pero sin parecerse a nada (distancia > 3; los objetos reales quedan bajo 1,6): un pedacito
    // suelto de otro objeto. No vota, y así no suena.
    if (!m.borde) { if (m.vozDistancia < 3) votos.enteros.push(mejor); }
    else if (centrado) votos.borde.push(mejor);
    D.votosNuevos.set(m.id, votos);
    const lista = votos.enteros.length ? votos.enteros : votos.borde;
    if (!lista.length) return mejor;                    // sin votos todavía: una conjetura, que no suena
    const cuenta = {};
    for (const x of lista) cuenta[x] = (cuenta[x] || 0) + 1;
    return Object.keys(cuenta).reduce((a, b) => (cuenta[a] >= cuenta[b] ? a : b));
  }

  // ¿Ya está segura? Tres cuadros viéndolo entero, o veinte viéndolo cortado (si nunca cabe).
  function vozSegura(D, m) {
    const v = D.votosNuevos.get(m.id);
    return !!v && (v.enteros.length >= 3 || v.borde.length >= 20);
  }

  // ── Sonido ──
  const VOCES = `
    const N = ${N};
    class Voces extends AudioWorkletProcessor {
      constructor() {
        super();
        this.v = new Map();
        this.port.onmessage = (e) => {
          const m = e.data;
          if (m.t === 'set') {
            let o = this.v.get(m.id);
            if (!o) {
              o = { x: Float32Array.from(m.x), y: Float32Array.from(m.y), tx: m.x, ty: m.y,
                    ph: 0, f: m.f, tf: m.f, g: 0, tg: m.g, fin: false,
                    ph2: 0, r: m.r, tr: m.r, k: 0, tk: m.k };
              this.v.set(m.id, o);
            } else {
              o.tx = m.x; o.ty = m.y; o.tf = m.f; o.tg = m.g; o.fin = false;
              o.tr = m.r; o.tk = m.k;
            }
          } else if (m.t === 'off') {
            const o = this.v.get(m.id);
            if (o) { o.tg = 0; o.fin = true; }
          } else if (m.t === 'nota') {
            // Una nota de caja de música: ataque corto y caída exponencial, sin deslizarse.
            const x = Float32Array.from(m.x), y = Float32Array.from(m.y);
            this.v.set(m.id, { x, y, tx: x, ty: y, ph: 0, f: m.f, tf: m.f, g: 0, ph2: 0,
              r: m.r, tr: m.r, k: m.k, tk: m.k, nota: true, pico: m.g, edad: 0,
              ataque: Math.round(0.004 * sampleRate), caida: Math.exp(-1 / (m.tau * sampleRate)) });
            let notas = 0;
            for (const o of this.v.values()) if (o.nota) notas++;
            for (const [id, o] of this.v) {   // como mucho 32 notas sonando: se apaga la más antigua
              if (notas <= 32) break;
              if (o.nota) { this.v.delete(id); notas--; }
            }
          }
        };
      }
      process(_i, outs) {
        const L = outs[0][0], R = outs[0][1];
        if (!L) return true;
        const n = L.length;
        L.fill(0); if (R) R.fill(0);
        for (const [id, o] of this.v) {
          for (let k = 0; k < N; k++) {
            o.x[k] += (o.tx[k] - o.x[k]) * 0.15;
            o.y[k] += (o.ty[k] - o.y[k]) * 0.15;
          }
          o.f += (o.tf - o.f) * 0.2;
          o.r += (o.tr - o.r) * 0.2;
          const inc = o.f * N / sampleRate, inc2 = inc * o.r;
          for (let i = 0; i < n; i++) {
            if (o.nota) {
              o.g = o.edad < o.ataque ? o.pico * o.edad / o.ataque : o.g * o.caida;
              o.edad++;
            } else {
              o.g += (o.tg - o.g) * 0.003;
              o.k += (o.tk - o.k) * 0.003;
            }
            // Voz principal y segunda voz (el color), con la misma onda; se normaliza para no subir el volumen.
            const i0 = o.ph | 0, fr = o.ph - i0, i1 = (i0 + 1) % N;
            const j0 = o.ph2 | 0, fr2 = o.ph2 - j0, j1 = (j0 + 1) % N;
            const amp = o.g / (1 + o.k);
            L[i] += ((o.x[i0] + (o.x[i1] - o.x[i0]) * fr) + o.k * (o.x[j0] + (o.x[j1] - o.x[j0]) * fr2)) * amp;
            if (R) R[i] += ((o.y[i0] + (o.y[i1] - o.y[i0]) * fr) + o.k * (o.y[j0] + (o.y[j1] - o.y[j0]) * fr2)) * amp;
            o.ph += inc;
            if (o.ph >= N) o.ph -= N;
            o.ph2 += inc2;
            if (o.ph2 >= N) o.ph2 -= N;
          }
          if (o.nota ? o.edad > o.ataque && o.g < 1e-4 : o.fin && o.g < 1e-4) this.v.delete(id);
        }
        return true;
      }
    }
    registerProcessor('voces', Voces);
  `;

  let nodoFig = null;
  let ac = null, nodo = null, anL = null, anR = null, bufL = null, bufR = null, iniciando = null;

  function iniciarAudio() {
    if (iniciando) return iniciando;
    iniciando = (async () => {
      ac = new AudioContext();
      const url = URL.createObjectURL(new Blob([VOCES], { type: 'application/javascript' }));
      await ac.audioWorklet.addModule(url);
      const n = new AudioWorkletNode(ac, 'voces', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
      const comp = ac.createDynamicsCompressor();
      const master = ac.createGain();
      master.gain.value = 0.6;
      n.connect(comp).connect(master).connect(ac.destination);
      const split = ac.createChannelSplitter(2);
      n.connect(split);
      anL = ac.createAnalyser(); anR = ac.createAnalyser();
      anL.fftSize = anR.fftSize = 2048;
      split.connect(anL, 0); split.connect(anR, 1);
      bufL = new Float32Array(anL.fftSize); bufR = new Float32Array(anR.fftSize);
      nodo = n;
      // Las voces figurativas: otro procesador, al mismo compresor y al mismo osciloscopio.
      try {
        await ac.audioWorklet.addModule('figurativo.js');
        nodoFig = new AudioWorkletNode(ac, 'figurativas', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
        nodoFig.connect(comp);
        nodoFig.connect(split);
      } catch (_) {
        avisar('no se pudo cargar figurativo.js: el modo figurativo queda en silencio');
      }
      if (ac.state !== 'running') await ac.resume();
    })();
    return iniciando;
  }

  // ── Dibujo ──
  function trazarForma(ctx, m, fx, fy) {
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const a = (i + 0.5) / N * TAU - Math.PI;
      const x = fx(m.cx + m.radios[i] * Math.cos(a));
      const y = fy(m.cy + m.radios[i] * Math.sin(a));
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath();
  }

  function dibujarDisco(D) {
    const ctx = D.ctx, w = D.canvas.width, h = D.canvas.height, manchas = D.manchas;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const k = zoom * dpr;
    ctx.setTransform(k, 0, 0, k, w / 2, h / 2);
    dibujarEscena(ctx, D, k);

    ctx.lineWidth = 1 / zoom;
    ctx.strokeStyle = manchas.length ? COL.acento : COL.tinta;
    ctx.strokeRect(CAM.x, CAM.y, CAM.w, CAM.h);

    ctx.strokeStyle = COL.acento;
    for (const m of manchas) {
      trazarForma(ctx, m, x => CAM.x + x * MM_PX, y => CAM.y + y * MM_PX);
      ctx.stroke();
    }

    if (D.modo !== 'dron') dibujarLectura(D);
    if (D.modo === 'figurativo') {                      // qué cree la cámara que es cada objeto
      ctx.save();
      ctx.font = `${10 / zoom}px ui-monospace, Menlo, monospace`;
      ctx.fillStyle = COL.tinta;
      ctx.globalAlpha = 0.75;
      for (const m of manchas) if (m.voz) ctx.fillText(NOMBRE_VOZ[m.voz], CAM.x + m.cx * MM_PX + 8 / zoom, CAM.y + m.cy * MM_PX - 8 / zoom);
      ctx.restore();
    }
  }

  // Caja de música: límites de las pistas, línea de lectura y las notas que acaban de sonar.
  // Se dibuja solo en la vista del disco; la cámara no lo ve.
  function dibujarLectura(D) {
    const ctx = D.ctx;
    ctx.save();
    ctx.strokeStyle = COL.tinta;
    ctx.globalAlpha = 0.35;
    ctx.setLineDash([4 / zoom, 4 / zoom]);
    for (const r of Reglas.PISTAS) { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.5 / zoom;
    ctx.beginPath(); ctx.moveTo(0, CAM.y); ctx.lineTo(0, CAM.y + CAM.h); ctx.stroke();

    const ahora = performance.now(), destellos = D.destellos;
    while (destellos.length && ahora - destellos[0].t > 900) destellos.shift();
    ctx.font = `${11 / zoom}px ui-monospace, Menlo, monospace`;
    ctx.textBaseline = 'middle';
    for (const d of destellos) {
      const v = (ahora - d.t) / 900;
      ctx.globalAlpha = 1 - v;
      ctx.strokeStyle = ctx.fillStyle = COL.acento;
      ctx.lineWidth = 2 / zoom;
      ctx.beginPath(); ctx.arc(0, d.y, (4 + 14 * v) / zoom, 0, TAU); ctx.stroke();
      ctx.fillText(d.texto, 12 / zoom, d.y);
    }
    ctx.restore();
  }

  // Se llama justo después de analizar el disco D: la cámara y la máscara todavía son las suyas.
  function dibujarVista(D) {
    const s = vista.width / CW, manchas = D.manchas;
    vctx.setTransform(1, 0, 0, 1, 0, 0);
    vctx.imageSmoothingEnabled = false;
    vctx.drawImage(cam, 0, 0, vista.width, vista.height);

    // Lo que la cámara separa del fondo.
    const a = capaImg.data;
    for (let i = 0, j = 0; i < P; i++, j += 4) {
      if (mascara[i]) { a[j] = 229; a[j + 1] = 72; a[j + 2] = 43; a[j + 3] = 80; }
      else a[j + 3] = 0;
    }
    kctx.putImageData(capaImg, 0, 0);
    vctx.drawImage(capa, 0, 0, vista.width, vista.height);

    if (D.modo !== 'dron') {
      vctx.strokeStyle = COL.tinta;
      vctx.lineWidth = 2;
      vctx.beginPath(); vctx.moveTo(LINEA_X * s, 0); vctx.lineTo(LINEA_X * s, vista.height); vctx.stroke();
    }

    // Las mediciones: rayos desde el centro y el contorno resultante.
    for (const m of manchas) {
      vctx.strokeStyle = COL.tenue;
      vctx.lineWidth = 1;
      vctx.beginPath();
      for (let i = 0; i < N; i += 8) {
        const ang = (i + 0.5) / N * TAU - Math.PI;
        vctx.moveTo(m.cx * s, m.cy * s);
        vctx.lineTo((m.cx + m.radios[i] * Math.cos(ang)) * s, (m.cy + m.radios[i] * Math.sin(ang)) * s);
      }
      vctx.stroke();

      vctx.strokeStyle = COL.acento;
      vctx.lineWidth = 2;
      trazarForma(vctx, m, x => x * s, y => y * s);
      vctx.stroke();

      vctx.fillStyle = COL.tinta;
      vctx.fillRect(m.cx * s - 2, m.cy * s - 2, 4, 4);
      vctx.font = `${11 * (vista.width / vista.clientWidth || 1)}px ui-monospace, Menlo, monospace`;
      vctx.fillText(String(m.id).padStart(2, '0') + (D.modo === 'figurativo' && m.voz ? ' ' + NOMBRE_VOZ[m.voz] : ''), m.cx * s + 8, m.cy * s - 8);
    }
  }

  function dibujarOsc() {
    const w = osc.width, h = osc.height;
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, w, h);
    if (!anL) return;
    anL.getFloatTimeDomainData(bufL);
    anR.getFloatTimeDomainData(bufR);
    let pico = 0;
    for (let i = 0; i < bufL.length; i++) pico = Math.max(pico, Math.abs(bufL[i]), Math.abs(bufR[i]));
    const c = w / 2, k = w * 0.42 / Math.max(pico, 0.2);
    octx.strokeStyle = COL.tinta;
    octx.lineWidth = 1.2 * dpr;
    octx.beginPath();
    for (let i = 0; i < bufL.length; i++) {
      const x = c + bufL[i] * k, y = h / 2 - bufR[i] * k;
      if (i) octx.lineTo(x, y); else octx.moveTo(x, y);
    }
    octx.stroke();
  }

  const dec = v => v >= 1 ? '1.0' : v.toFixed(2).replace(/^0/, '');

  function escribirDatos(D) {
    const L = [];
    const PISTA = { '-1': 'interior', '0': 'media', '1': 'exterior' };
    if (discos.length > 1) L.push(`disco ${discos.indexOf(D) + 1}${D.silencio ? '  (silenciado)' : ''}`, '');
    for (const m of [...D.manchas].sort((a, b) => a.id - b.id)) {
      const id = String(m.id).padStart(2, '0');
      if (D.modo === 'figurativo' && m.nota) {
        const n = m.nota;
        const rol = !m.voz ? '' : IMPULSIVAS.has(m.voz) ? 'al cruzar' : 'mientras se ve';
        L.push(`${id}  ${(NOMBRE_VOZ[m.voz] || '…').padEnd(15)} ${m.vozDistancia == null ? '' : 'dist ' + m.vozDistancia.toFixed(2)}${m.borde ? '  parcial' : ''}`);
        L.push(`    Ø ${String(Math.round(m.diametro)).padStart(3)} mm  →  ${Reglas.nombre(n.midi)}${n.segunda == null ? '' : ' + ' + Reglas.nombre(n.segunda)}   ${rol}`);
        L.push(`    alarg ${m.alarg.toFixed(1)}  relleno ${dec(Math.min(1, m.relleno))}  luz ${dec(m.luz)}  sat ${dec(m.sat)}  text ${dec(m.textura)}`);
        L.push('');
        continue;
      }
      if (D.modo === 'caja' && m.nota) {
        const n = m.nota;
        L.push(`${id}  Ø ${String(Math.round(m.diametro)).padStart(3)} mm  →  ${Reglas.nombre(n.midi).padEnd(5)} pista ${PISTA[n.pista]}${m.borde ? '  parcial' : ''}`);
        L.push(`    luz ${dec(m.luz)}    →  int ${dec(n.intensidad)}   ${n.resonancia.toFixed(1)} s`);
        L.push(`    tono ${m.tono == null ? '  —' : String(Math.round(m.tono)).padStart(3) + '°'}   →  ${n.segunda == null ? '—' : '+ ' + Reglas.nombre(n.segunda) + '  ' + dec(n.mezcla)}`);
        L.push('');
        continue;
      }
      L.push(`${id}  Ø ${String(Math.round(m.diametro)).padStart(3)} mm  →  ${String(Math.round(m.frecuencia)).padStart(4)} Hz${m.borde ? '   parcial' : ''}`);
      L.push(`    luz ${dec(m.luz)}    →  vol ${dec(m.volumen)}`);
      L.push(`    tono ${m.tono == null ? '  —' : String(Math.round(m.tono)).padStart(3) + '°'}   →  ${m.intervalo ? m.intervalo + '  ' + dec(m.mezcla) : '—'}`);
      L.push('');
    }
    datos.textContent = L.join('\n');
  }

  // ── Perillas ──
  // Arrastrar en vertical cambia el valor (Shift: fino). Rueda: de a pasos. Doble clic: valor inicial.
  // estado: el objeto donde vive el valor (estado[def.id]); alCambiar(id): se llama después de cada cambio.
  const GIRO = 135;   // grados a cada lado desde arriba
  const punto = (r, a) => {
    const t = a * Math.PI / 180;
    return `${(24 + r * Math.sin(t)).toFixed(2)} ${(24 - r * Math.cos(t)).toFixed(2)}`;
  };
  const arco = (r, a0, a1) => {
    if (a1 < a0) [a0, a1] = [a1, a0];
    if (a1 - a0 < 0.5) return '';
    return `M ${punto(r, a0)} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${punto(r, a1)}`;
  };

  function crearPerilla(def, estado, alCambiar) {
    const el = document.createElement('div');
    el.className = 'perilla';
    el.title = `${def.ayuda}\nArrastrar ↕ · Shift: fino · doble clic: reiniciar`;
    const inicial = def.ini.toFixed(def.decimales || 0) + (def.unidad || '');
    el.innerHTML = `
      <button class="reiniciar" type="button" title="Volver a ${inicial}">↺</button>
      <svg viewBox="0 0 48 48">
        <path class="pista"/><path class="valor"/>
        <circle class="cuerpo" cx="24" cy="24" r="14.5"/>
        <line class="aguja" x1="24" y1="24" x2="24" y2="12"/>
      </svg>
      <div class="caja"></div>
      <div class="nombre">${def.nombre}</div>`;
    const [pista, valor] = el.querySelectorAll('path');
    const aguja = el.querySelector('line'), caja = el.querySelector('.caja'), reiniciar = el.querySelector('.reiniciar');
    const ang = v => -GIRO + 2 * GIRO * (v - def.min) / (def.max - def.min);
    const dec = def.decimales || 0;
    pista.setAttribute('d', arco(20, -GIRO, GIRO));

    function pintar() {
      const v = estado[def.id];
      valor.setAttribute('d', arco(20, ang(def.ini), ang(v)));   // el arco parte del valor inicial
      aguja.setAttribute('transform', `rotate(${ang(v)} 24 24)`);
      caja.textContent = v.toFixed(dec) + (def.unidad || '');
      el.classList.toggle('cambiada', v !== def.ini);
      reiniciar.disabled = v === def.ini;
    }

    function fijar(v) {
      const q = 10 ** dec;
      v = Math.round(Math.min(def.max, Math.max(def.min, v)) * q) / q;
      if (v === estado[def.id]) return;
      estado[def.id] = v;
      pintar();
      alCambiar(def.id);
    }

    let toma = null;
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      toma = { y: e.clientY, v: estado[def.id] };
      el.classList.add('activa');
    });
    el.addEventListener('pointermove', e => {
      if (!toma) return;
      toma.v += (toma.y - e.clientY) * (def.max - def.min) / 160 * (e.shiftKey ? 0.1 : 1);
      toma.y = e.clientY;
      fijar(toma.v);
    });
    const fin = () => { toma = null; el.classList.remove('activa'); };
    el.addEventListener('pointerup', fin);
    el.addEventListener('pointercancel', fin);
    el.addEventListener('dblclick', () => fijar(def.ini));

    // Botón ↺: vuelve al valor inicial. No inicia arrastre ni toma el foco (Espacio sigue pausando).
    reiniciar.addEventListener('pointerdown', e => e.stopPropagation());
    reiniciar.addEventListener('mousedown', e => e.preventDefault());
    reiniciar.addEventListener('click', () => fijar(def.ini));
    // Rueda: de a un paso entero de la resolución de la perilla (si no, el redondeo acumula error). Shift: el mínimo.
    const minimo = 10 ** -dec;
    const paso = def.paso || Math.max(minimo, Math.round((def.max - def.min) / 100 / minimo) * minimo);
    el.addEventListener('wheel', e => {
      e.preventDefault();
      fijar(estado[def.id] - Math.sign(e.deltaY || e.deltaX) * (e.shiftKey ? minimo : paso));
    }, { passive: false });

    pintar();
    el.pintar = pintar;
    return el;
  }

  // ── Bucle ──
  function cuadro(t) {
    const dt = Math.min(0.1, (t - tPrev) / 1000);
    tPrev = t;
    for (const D of discos) if (D.girando) D.angulo += TAU * dt * RPM[D.marcha] / 60;
    actualizarArrastre();
    if (huellasSucias) calcularHuellas();
    const conVista = !document.body.classList.contains('sin-lado');
    for (const D of discos) {
      D.manchas = analizar(D);
      if (D === actual && conVista) dibujarVista(D);
      dibujarDisco(D);
    }
    dibujarOsc();
    if (cuadroN++ % 6 === 0) {
      escribirDatos(actual);
      discos.forEach(escribirPie);
    }
    requestAnimationFrame(cuadro);
  }

  // Reparte los discos en filas y columnas, lo más grandes que quepan.
  function ajustar() {
    dpr = window.devicePixelRatio || 1;
    const n = discos.length, W = contenedor.clientWidth - 32, H = contenedor.clientHeight - 24;
    const PIE = n > 1 ? 26 : 0, HX = 24, HY = 16;
    let lado = 0, cols = 1;
    for (let c = 1; c <= n; c++) {
      const f = Math.ceil(n / c);
      const l = Math.min((W - HX * (c - 1)) / c, (H - f * PIE - HY * (f - 1)) / f);
      if (l > lado) { lado = l; cols = c; }
    }
    lado = Math.max(140, Math.floor(lado));
    // Filas centradas (también la última, si queda incompleta): el ancho de una fila completa fija dónde se corta.
    discosEl.style.width = (cols * lado + (cols - 1) * HX + 1) + 'px';
    const px = Math.round(lado * dpr);
    for (const D of discos) {
      D.el.style.width = lado + 'px';
      D.canvas.style.width = D.canvas.style.height = lado + 'px';
      if (D.canvas.width !== px) D.canvas.width = D.canvas.height = px;
    }
    zoom = lado / (2 * R + 24);
    const ow = osc.clientWidth || 260;
    if (ow > 0) osc.width = osc.height = Math.round(ow * dpr);
    if (vista.width !== CW * 4) { vista.width = CW * 4; vista.height = CH * 4; }
  }

  // ── Interacción con los discos ──
  function aMundo(e, D) {
    const r = D.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left - r.width / 2) / zoom, y: (e.clientY - r.top - r.height / 2) / zoom };
  }

  // El disco que está bajo el puntero, si lo hay.
  function discoBajo(e) {
    for (const D of discos) {
      const p = aMundo(e, D);
      if (Math.hypot(p.x, p.y) <= R) return D;
    }
    return null;
  }

  function tocar(D, p) {
    for (let i = D.objetos.length - 1; i >= 0; i--) {
      const o = D.objetos[i], c = centroObjeto(o, D.angulo), { w, h } = medidas(o);
      const a = -(o.rot + D.angulo), dx = p.x - c.x, dy = p.y - c.y;
      const lx = dx * Math.cos(a) - dy * Math.sin(a);
      const ly = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(lx) <= w / 2 && Math.abs(ly) <= h / 2) return o;
    }
    return null;
  }

  function actualizarArrastre() {
    if (!arrastre) return;
    const { D, o } = arrastre;
    const x = arrastre.px + arrastre.gx, y = arrastre.py + arrastre.gy;
    o.r = Math.hypot(x, y);
    o.th = Math.atan2(y, x) - D.angulo;
  }

  // Soltar fuera del disco quita el objeto, salvo que caiga sobre otro disco: entonces se muda a ese.
  function soltarObjeto(e) {
    if (!arrastre) return;
    actualizarArrastre();
    const { D, o, gx, gy } = arrastre;
    arrastre = null;
    D.canvas.style.cursor = 'default';
    if (o.r <= R) return;
    D.objetos.splice(D.objetos.indexOf(o), 1);
    const otro = e && discoBajo(e);
    if (otro && otro !== D) {
      const p = aMundo(e, otro), x = p.x + gx, y = p.y + gy;
      otro.objetos.push({ ...o, r: Math.min(R, Math.hypot(x, y)), th: Math.atan2(y, x) - otro.angulo, rot: o.rot + D.angulo - otro.angulo });
      otro.preset = '';
      elegir(otro);
    }
  }

  function escucharDisco(D) {
    const c = D.canvas;
    c.addEventListener('pointerdown', e => {
      iniciarAudio();
      if (actual !== D) elegir(D);
      const p = aMundo(e, D), o = tocar(D, p);
      if (!o) return;
      c.setPointerCapture(e.pointerId);
      const cc = centroObjeto(o, D.angulo);
      arrastre = { D, o, px: p.x, py: p.y, gx: cc.x - p.x, gy: cc.y - p.y };
      D.objetos.splice(D.objetos.indexOf(o), 1);
      D.objetos.push(o);
      D.preset = '';
      c.style.cursor = 'grabbing';
    });

    c.addEventListener('pointermove', e => {
      const p = aMundo(e, D);
      if (arrastre && arrastre.D === D) { arrastre.px = p.x; arrastre.py = p.y; }
      else if (!arrastre) c.style.cursor = tocar(D, p) ? 'grab' : 'default';
    });

    c.addEventListener('pointerup', soltarObjeto);
    c.addEventListener('pointercancel', soltarObjeto);

    // Rueda: tamaño. Shift + rueda: giro del objeto.
    c.addEventListener('wheel', e => {
      const o = tocar(D, aMundo(e, D));
      if (!o) return;
      e.preventDefault();
      const d = e.deltaY || e.deltaX;
      if (e.shiftKey) o.rot += Math.sign(d) * 0.08;
      else o.tam = Math.min(260, Math.max(12, o.tam * (d < 0 ? 1.06 : 1 / 1.06)));
      D.preset = '';
    }, { passive: false });
  }

  bandeja.addEventListener('pointerdown', e => {
    const t = e.target.closest('img');
    if (!t) return;
    e.preventDefault();
    iniciarAudio();
    const f = t.cloneNode();
    f.className = 'fantasma';
    document.body.append(f);
    const mover = ev => { f.style.left = ev.clientX + 'px'; f.style.top = ev.clientY + 'px'; };
    mover(e);
    const fin = ev => {
      window.removeEventListener('pointermove', mover);
      f.remove();
      const D = discoBajo(ev);
      if (D) {
        const p = aMundo(ev, D);
        D.objetos.push({ img: t, r: Math.hypot(p.x, p.y), th: Math.atan2(p.y, p.x) - D.angulo, rot: -D.angulo, tam: Number(t.dataset.mm) || TAM_INICIAL });
        D.preset = '';
        elegir(D);
      }
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', fin, { once: true });
  });

  // ── Transporte del disco elegido: botones − / + o flechas ↓ / ↑; Espacio pausa (Shift+Espacio: todos) ──
  function mostrarVelocidad() {
    const D = actual;
    rpm.textContent = `${RPM[D.marcha]} rpm`;
    rpm.title = `${+(60 / RPM[D.marcha]).toFixed(1)} s por vuelta`;
    rpm.classList.toggle('pausa', !D.girando);
    pausa.classList.toggle('detenido', !D.girando);
    pausa.title = D.girando ? 'Pausar (Espacio · Shift+Espacio: todos)' : 'Girar (Espacio · Shift+Espacio: todos)';
    menos.disabled = D.marcha === 0;
    mas.disabled = D.marcha === RPM.length - 1;
  }

  function cambiarVelocidad(paso) {
    actual.marcha = Math.min(RPM.length - 1, Math.max(0, actual.marcha + paso));
    mostrarVelocidad();
  }

  function alternarGiro(todos) {
    iniciarAudio();
    if (todos) {
      const girar = !discos.some(D => D.girando);
      for (const D of discos) D.girando = girar;
    } else actual.girando = !actual.girando;
    mostrarVelocidad();
  }

  // Los botones no toman el foco (Espacio sigue pausando); los selectores lo sueltan al elegir.
  controles.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  controles.addEventListener('change', e => { if (e.target.tagName === 'SELECT' || e.target.type === 'range') e.target.blur(); });
  pausa.addEventListener('click', e => alternarGiro(e.shiftKey));
  menos.addEventListener('click', () => cambiarVelocidad(-1));
  mas.addEventListener('click', () => cambiarVelocidad(1));

  otroDisco.addEventListener('click', () => {
    if (discos.length >= MAX_DISCOS) return;
    iniciarAudio();
    const D = crearDisco(actual);   // parte en la misma escala, modo, velocidad y ángulo que el elegido
    elegir(D);
    ajustar();
    avisar(`disco ${discos.length}: suelta objetos en él`);
  });

  // Todos al inicio a la vez: las rpm distintas vuelven a cruzarse desde el mismo punto.
  $('#sincronizar').addEventListener('click', () => {
    for (const D of discos) { D.angulo = 0; D.posPrevias = new Map(); D.girando = true; }
    mostrarVelocidad();
  });

  window.addEventListener('keydown', e => {
    if (editor.open || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
    if (e.code === 'Space') { e.preventDefault(); alternarGiro(e.shiftKey); }
    else if (e.code === 'ArrowUp') { e.preventDefault(); cambiarVelocidad(1); }
    else if (e.code === 'ArrowDown') { e.preventDefault(); cambiarVelocidad(-1); }
    else if (e.code === 'KeyM') modoMusico();
    else if (/^Digit[1-9]$/.test(e.code)) { const D = discos[Number(e.code.slice(5)) - 1]; if (D) elegir(D); }
  });

  // ── Paneles plegables y modo músico ──
  const PANELES = ['bandeja', 'lado', 'controles'];
  const NOMBRES = { bandeja: 'los objetos', lado: 'la cámara', controles: 'los controles' };
  const CLAVE_PANELES = 'partitura.paneles';

  function plegar(panel, oculto) {
    document.body.classList.toggle('sin-' + panel, oculto);
    const b = document.querySelector(`.plegar[data-panel="${panel}"]`);
    b.title = `${oculto ? 'Mostrar' : 'Ocultar'} ${NOMBRES[panel]} (M: todo)`;
    document.body.classList.toggle('musico', PANELES.every(p => document.body.classList.contains('sin-' + p)));
    try { localStorage.setItem(CLAVE_PANELES, JSON.stringify(PANELES.filter(p => document.body.classList.contains('sin-' + p)))); } catch (_) {}
  }

  function modoMusico() {
    const todo = PANELES.every(p => document.body.classList.contains('sin-' + p));
    for (const p of PANELES) plegar(p, !todo);
  }

  for (const b of document.querySelectorAll('.plegar')) {
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', () => plegar(b.dataset.panel, !document.body.classList.contains('sin-' + b.dataset.panel)));
  }
  $('#musico').addEventListener('mousedown', e => e.preventDefault());
  $('#musico').addEventListener('click', modoMusico);

  // ── Modo, escala y tónica del disco elegido ──
  for (const b of document.querySelectorAll('#modo button')) {
    b.addEventListener('click', () => { iniciarAudio(); fijarModo(actual, b.dataset.modo); actual.preset = ''; });
  }
  for (const nombre of Object.keys(Reglas.ESCALAS)) selEscala.add(new Option(nombre, nombre));
  Reglas.NOTAS.forEach((nombre, i) => selTonica.add(new Option(nombre, i)));
  selEscala.addEventListener('change', () => { actual.escala = selEscala.value; });
  selAfinacion.addEventListener('input', () => {
    actual.afinacion = Number(selAfinacion.value) / 100;
    valAfinacion.textContent = selAfinacion.value;
    actual.preset = '';
  });
  selTonica.addEventListener('change', () => { actual.tonica = Number(selTonica.value); });

  // ── Presets: disposiciones de objetos ya puestas en el disco ──
  // Los de fábrica están en presets.js; los tuyos se guardan en este navegador
  // y se pueden exportar o importar como archivo .json para compartirlos.
  // Una sinfonía es un preset con varios discos (campo «discos»): al cargarla reemplaza todos los discos.
  const CLAVE = 'partitura.presets';
  let propios = [];
  try { propios = JSON.parse(localStorage.getItem(CLAVE)) || []; } catch (_) { propios = []; }
  const guardarPropios = () => { try { localStorage.setItem(CLAVE, JSON.stringify(propios)); } catch (_) {} };
  const Sinfonias_ = typeof Sinfonias !== 'undefined' ? Sinfonias : [];

  const imagenes = new Map();   // src → <img>, compartidas entre la bandeja y los presets
  function imagen(src) {
    if (!imagenes.has(src)) {
      const enBandeja = [...bandeja.querySelectorAll('img')].find(i => i.getAttribute('src') === src);
      const img = enBandeja || new Image();
      if (!enBandeja) { img.draggable = false; img.src = src; }
      imagenes.set(src, img);
    }
    return imagenes.get(src);
  }

  let avisoT = 0;
  function avisar(texto) {
    aviso.textContent = texto;
    clearTimeout(avisoT);
    avisoT = setTimeout(() => { aviso.textContent = ''; }, 5000);
  }

  function listarPresets() {
    selPreset.innerHTML = '';
    selPreset.add(new Option('—', ''));
    const grupo = (titulo, lista, prefijo) => {
      if (!lista.length) return;
      const g = document.createElement('optgroup');
      g.label = titulo;
      lista.forEach((p, i) => g.append(new Option((p.discos ? '♫ ' : '') + p.nombre, prefijo + i)));
      selPreset.append(g);
    };
    grupo('sinfonías', Sinfonias_, 's');
    grupo('de fábrica', Presets, 'f');
    grupo('tuyos', propios, 'p');
    if (actual) selPreset.value = presetDe(actual.preset) ? actual.preset : '';
  }

  function presetDe(v) {
    if (!v) return null;
    const lista = { s: Sinfonias_, f: Presets, p: propios }[v[0]];
    return (lista && lista[Number(v.slice(1))]) || null;
  }

  // Una entrada de sinfonía: un preset de fábrica por su nombre (con cambios), o un disco completo.
  function resolver(d) {
    if (!d.preset) return d;
    const base = Presets.find(x => x.nombre === d.preset);
    return base ? { ...base, ...d } : null;
  }

  // Ángulos en grados, medidos en la pantalla al momento de guardar (0° a la derecha, -90° arriba).
  function cargarEnDisco(D, p) {
    callar(D);
    D.objetos.length = 0;
    D.angulo = 0;
    // La cámara olvida lo que vio: si no, un objeto nuevo que aparece donde estaba otro heredaría su
    // identidad (sus votos, su tamaño leído).
    D.previas = []; D.posPrevias = new Map(); D.historial = new Map(); D.votos = new Map(); D.destellos = [];
    for (const d of p.objetos || []) {
      D.objetos.push({ img: imagen(d.src), r: d.r, th: d.th * Math.PI / 180, rot: d.rot * Math.PI / 180, tam: d.tam });
    }
    if (p.modo) fijarModo(D, p.modo);
    if (p.afinacion != null) D.afinacion = limitar01(Number(p.afinacion));
    if (p.escala && Reglas.ESCALAS[p.escala]) D.escala = p.escala;
    if (p.tonica != null) D.tonica = Number(p.tonica);
    if (p.rpm) D.marcha = RPM.reduce((mejor, v, i) => Math.abs(v - p.rpm) < Math.abs(RPM[mejor] - p.rpm) ? i : mejor, 0);
    D.girando = true;
  }

  function cargarPreset(v) {
    const p = presetDe(v);
    if (!p) return;
    iniciarAudio();
    if (p.discos) {
      while (discos.length) quitarDisco(discos[0], true);
      for (const d of p.discos.slice(0, MAX_DISCOS)) {
        const r = resolver(d);
        if (!r) continue;
        const D = crearDisco();
        cargarEnDisco(D, r);
        D.preset = v;
      }
      if (!discos.length) crearDisco();
      elegir(discos[0]);
      ajustar();
    } else {
      cargarEnDisco(actual, p);
      actual.preset = v;
      mostrarControles();
    }
    avisar(`«${p.nombre}» cargado`);
  }

  const limitar01 = v => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.6);
  const grados = a => Math.round(((a * 180 / Math.PI) % 360 + 540) % 360 - 180);
  function datosDisco(D) {
    const validos = D.objetos.filter(o => !o.img.getAttribute('src').startsWith('blob:'));
    return {
      omitidos: D.objetos.length - validos.length,
      datos: {
        modo: D.modo, rpm: RPM[D.marcha], escala: D.escala, tonica: D.tonica, afinacion: D.afinacion,
        objetos: validos.map(o => ({
          src: o.img.getAttribute('src'),
          r: Math.round(o.r), th: grados(o.th + D.angulo), rot: grados(o.rot + D.angulo), tam: Math.round(o.tam * 10) / 10,
        })),
      },
    };
  }

  // Con un disco se guarda un preset; con varios, la sinfonía entera.
  function presetActual(nombre) {
    const todos = discos.map(datosDisco);
    const omitidos = todos.reduce((s, x) => s + x.omitidos, 0);
    const p = discos.length > 1 ? { nombre, discos: todos.map(x => x.datos) } : { nombre, ...todos[0].datos };
    return { p, omitidos };
  }

  const vacio = () => discos.every(D => !D.objetos.length);

  selPreset.addEventListener('change', () => cargarPreset(selPreset.value));

  $('#guardar').addEventListener('click', () => {
    if (vacio()) return avisar('no hay objetos en los discos');
    const nombre = prompt(discos.length > 1 ? `Nombre de la sinfonía (${discos.length} discos):` : 'Nombre del preset:', `mío ${propios.length + 1}`);
    if (!nombre) return;
    const { p, omitidos } = presetActual(nombre.trim());
    propios.push(p);
    guardarPropios();
    const v = 'p' + (propios.length - 1);
    for (const D of discos) D.preset = discos.length > 1 ? v : '';
    actual.preset = v;
    listarPresets();
    avisar(`guardado${omitidos ? ` (sin ${omitidos} imagen(es) que no están en assets/)` : ''}`);
  });

  $('#borrar').addEventListener('click', () => {
    const v = selPreset.value;
    if (!v || v[0] !== 'p') return avisar('elige uno de los tuyos para borrarlo');
    const [p] = propios.splice(Number(v.slice(1)), 1);
    guardarPropios();
    for (const D of discos) if (D.preset && D.preset[0] === 'p') D.preset = '';
    listarPresets();
    avisar(`«${p.nombre}» borrado`);
  });

  $('#exportar').addEventListener('click', () => {
    if (vacio()) return avisar('no hay objetos en los discos');
    const { p } = presetActual(presetDe(actual.preset)?.nombre || (discos.length > 1 ? 'sinfonía' : 'preset'));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }));
    a.download = `preset-${p.nombre.replace(/[^\w\-áéíóúñ ]+/gi, '').replace(/\s+/g, '-')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  $('#importar').addEventListener('click', () => archivoPreset.click());
  archivoPreset.addEventListener('change', async () => {
    const f = archivoPreset.files[0];
    archivoPreset.value = '';
    if (!f) return;
    try {
      const p = JSON.parse(await f.text());
      if (!Array.isArray(p.objetos) && !Array.isArray(p.discos)) throw new Error('sin objetos');
      p.nombre = p.nombre || f.name.replace(/\.json$/, '');
      propios.push(p);
      guardarPropios();
      listarPresets();
      cargarPreset('p' + (propios.length - 1));
      avisar(`«${p.nombre}» importado`);
    } catch (_) {
      avisar('ese archivo no es un preset válido');
    }
  });

  $('#vaciar').addEventListener('click', () => {
    callar(actual);
    actual.objetos.length = 0;
    actual.previas = []; actual.historial = new Map(); actual.votos = new Map();
    actual.preset = '';
    selPreset.value = '';
  });

  // ── Objetos: carpeta assets ──
  // mm: tamaño real del lado mayor de la imagen (de assets/medidas.json), si se conoce.
  function agregarABandeja(src, mm) {
    const img = new Image();
    img.draggable = false;
    img.src = src;
    if (mm) img.dataset.mm = mm;
    bandeja.insertBefore(img, soltar);
    img.addEventListener('load', () => { huellasSucias = true; });
    return img;
  }

  async function cargarAssets() {
    let lista = [];
    try { const r = await fetch('lista-assets', { cache: 'no-store' }); if (r.ok) lista = await r.json(); } catch (_) {}
    if (!lista.length) {
      try { const r = await fetch('assets/lista.json', { cache: 'no-store' }); if (r.ok) lista = await r.json(); } catch (_) {}
    }
    let medidas = {};
    try { const r = await fetch('assets/medidas.json', { cache: 'no-store' }); if (r.ok) medidas = await r.json(); } catch (_) {}
    for (const src of lista) {
      const ya = imagenes.get(encodeURI(src));   // un preset ya la cargó: se reusa y queda en la bandeja
      if (ya) { if (medidas[src.split('/').pop()]) ya.dataset.mm = medidas[src.split('/').pop()]; bandeja.insertBefore(ya, soltar); }
      else agregarABandeja(encodeURI(src), medidas[src.split('/').pop()]);
    }
  }

  // ── Objeto nuevo desde una foto: se recorta el fondo y se le da su tamaño real ──
  // El fondo se estima con los bordes de la foto (admite un degradé de luz). Se quita lo que se parece
  // a ese fondo y está conectado con el borde, incluidas las sombras: más oscuras pero del mismo color.
  // Lo que queda encerrado dentro del objeto se conserva.
  const editor = $('#editor'), eOriginal = $('#eOriginal'), eEscala = $('#eEscala');
  const eNombre = $('#eNombre'), eAviso = $('#eAviso'), eGuardar = $('#eGuardar');
  const ED_LADO = 900;   // px del lado mayor con que se procesa y se guarda
  const ED_AJUSTES = [
    { id: 'tolerancia', nombre: 'recorte', min: 0, max: 100, ini: 30, ayuda: 'Cuánto puede diferir un píxel del fondo y aun así quitarse' },
    { id: 'sombras', nombre: 'sombras', min: 0, max: 100, ini: 70, ayuda: 'Qué tan oscuras y marcadas pueden ser las sombras que se quitan' },
    { id: 'borde', nombre: 'borde', min: 0, max: 4, ini: 1, unidad: 'px', decimales: 1, ayuda: 'Suaviza el borde del recorte' },
    { id: 'tam', nombre: 'tamaño', min: 10, max: 260, ini: 100, unidad: 'mm', paso: 2, ayuda: 'Tamaño real del lado mayor del objeto, en milímetros' },
  ];
  const ed = {};
  for (const a of ED_AJUSTES) ed[a.id] = a.ini;
  const edPerillas = ED_AJUSTES.map(def => crearPerilla(def, ed, id => (id === 'tam' ? dibujarEscalaEditor() : programarRecorte())));
  $('#ePerillas').append(...edPerillas);

  let foto = null, corte = null, edPend = 0;
  const cola = [];

  function encolarFotos(archivos) {
    for (const f of archivos) if (f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name)) cola.push(f);
    if (!editor.open) siguienteFoto();
  }

  async function siguienteFoto() {
    const f = cola.shift();
    if (!f) return;
    const url = URL.createObjectURL(f);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      foto = prepararFoto(img, f);
    } catch (_) {
      URL.revokeObjectURL(url);
      avisar(`no se pudo leer «${f.name}»`);
      return siguienteFoto();
    }
    URL.revokeObjectURL(url);
    eNombre.value = nombreArchivo(f.name);
    ed.tam = 100;
    ed.sombras = sombrasInicial(foto);
    for (const p of edPerillas) p.pintar();
    eAviso.textContent = foto.alfa ? 'la imagen ya tiene fondo transparente: solo se recorta el borde'
      : ed.sombras < 70 ? 'el objeto se parece a una sombra del fondo: «sombras» parte más bajo' : '';
    if (!editor.open) editor.showModal();
    recortar();
  }

  // Un objeto claro y sin color (una piedra gris sobre papel) se confunde con una sombra.
  // Si el objeto mantiene su tamaño entre quitar sombras fuertes (60 → 80), es un objeto: se parte en 70.
  // Si se sigue achicando, se lo está comiendo: se parte en 30.
  function sombrasInicial(f) {
    if (f.alfa) return 70;
    const area = s => {
      const r = recortarFoto(f, { ...ed, sombras: s });
      let a = 0;
      if (r) for (let i = 0; i < r.alfa.length; i++) if (r.alfa[i] > 127) a++;
      return a;
    };
    const a80 = area(80), a60 = area(60);
    return a80 > 0 && a60 / a80 < 1.1 ? 70 : 30;
  }

  const nombreArchivo = n => n.replace(/\.[^.]+$/, '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'objeto';

  function prepararFoto(img, archivo) {
    const k = Math.min(1, ED_LADO / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data;
    // ¿Ya viene recortada? (PNG con el borde transparente)
    let transp = 0, total = 0;
    for (let i = 0; i < w; i++) { total += 2; transp += (d[i * 4 + 3] < 200) + (d[((h - 1) * w + i) * 4 + 3] < 200); }
    for (let j = 0; j < h; j++) { total += 2; transp += (d[(j * w) * 4 + 3] < 200) + (d[(j * w + w - 1) * 4 + 3] < 200); }
    const ext = (archivo.name.match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();
    return { w, h, d, alfa: transp / total > 0.3, archivo, ext };
  }

  // El fondo como un plano de color por canal (a + b·x + c·y), ajustado a los píxeles del borde.
  // Dos pasadas: la segunda descarta los píxeles del borde que no se parecen (el objeto tocando el borde).
  function modeloFondo(f) {
    const { w, h, d } = f;
    const m = Math.max(2, Math.round(Math.min(w, h) * 0.03));
    const paso = Math.max(1, Math.round((w + h) / 600));
    const muestras = [];
    for (let y = 0; y < h; y += paso) for (let x = 0; x < w; x += paso) {
      if (x >= m && x < w - m && y >= m && y < h - m) continue;
      const j = (y * w + x) * 4;
      muestras.push([x / (w - 1 || 1), y / (h - 1 || 1), d[j], d[j + 1], d[j + 2]]);
    }
    let usar = muestras, plano = null;
    for (let pasada = 0; pasada < 2; pasada++) {
      plano = [0, 1, 2].map(c => ajustarPlano(usar, c));
      const res = muestras.map(s => [0, 1, 2].reduce((t, c) => t + Math.abs(s[2 + c] - (plano[c][0] + plano[c][1] * s[0] + plano[c][2] * s[1])), 0));
      const orden = [...res].sort((a, b) => a - b), corte = Math.max(15, 2.5 * orden[orden.length >> 1]);
      const sig = muestras.filter((_, i) => res[i] <= corte);
      if (sig.length < 20) break;
      usar = sig;
    }
    return plano;
  }

  // Mínimos cuadrados para v = a + b·u + c·w, resolviendo el sistema 3×3.
  function ajustarPlano(muestras, c) {
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [0, 0, 0];
    for (const s of muestras) {
      const f = [1, s[0], s[1]], v = s[2 + c];
      for (let i = 0; i < 3; i++) { B[i] += f[i] * v; for (let k = 0; k < 3; k++) A[i][k] += f[i] * f[k]; }
    }
    const det = M => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
    const D = det(A);
    if (Math.abs(D) < 1e-9) return [B[0] / Math.max(1, A[0][0]), 0, 0];
    return [0, 1, 2].map(i => det(A.map((fila, r) => fila.map((x, k) => (k === i ? B[r] : x)))) / D);
  }

  function recortarFoto(f, o) {
    const { w, h, d } = f, n = w * h;
    let fg = new Uint8Array(n);
    if (f.alfa) {
      for (let i = 0; i < n; i++) fg[i] = d[i * 4 + 3] > 127 ? 1 : 0;
    } else {
      const [pr, pg, pb] = modeloFondo(f);
      const tolC = 3 + o.tolerancia * 0.3;              // diferencia de color (cromaticidad ×100)
      const tolBaja = 0.03 + o.tolerancia * 0.002;      // fondo seguro: casi la misma luz
      const tolAlta = 0.05 + o.tolerancia * 0.004;      // más claro que el fondo: ya es objeto
      const tolPaso = 12 + o.sombras * 0.4;             // qué tan brusca puede ser una sombra: salto tolerado a 3 px
      const sombra = 1 - tolBaja - o.sombras * 0.008;   // lo más oscuro que puede ser una sombra
      // tipo 2: fondo seguro. tipo 1: podría ser sombra (más oscuro, mismo color). 0: objeto.
      const tipo = new Uint8Array(n);
      for (let y = 0; y < h; y++) {
        const v = y / (h - 1 || 1);
        for (let x = 0; x < w; x++) {
          const u = x / (w - 1 || 1), i = y * w + x, j = i * 4;
          const fr = pr[0] + pr[1] * u + pr[2] * v, fgc = pg[0] + pg[1] * u + pg[2] * v, fb = pb[0] + pb[1] * u + pb[2] * v;
          const r = d[j], g = d[j + 1], b = d[j + 2];
          const lp = r + g + b + 3, lf = fr + fgc + fb + 3;
          // En fondos oscuros el color es puro ruido: pesa menos.
          const dc = (Math.abs(r / lp - fr / lf) + Math.abs(g / lp - fgc / lf) + Math.abs(b / lp - fb / lf)) * 150 * lf / (lf + 150);
          const q = lp / lf;
          if (q >= 1 + tolAlta) continue;
          if (dc < tolC && q > 1 - tolBaja) tipo[i] = 2;
          else if (dc < tolC * 1.5 && q > sombra) tipo[i] = 1;
        }
      }
      // Una sombra oscurece el fondo de a poco; un objeto tiene borde. La foto suavizada (sin el grano)
      // se compara con el píxel 3 px atrás: si el salto es brusco, ahí empieza un objeto.
      const sv = suavizarRGB(d, w, h);
      const salto = (j, k) => Math.abs(sv[j * 3] - sv[k * 3]) + Math.abs(sv[j * 3 + 1] - sv[k * 3 + 1]) + Math.abs(sv[j * 3 + 2] - sv[k * 3 + 2]);
      // Fondo: lo que se parece al fondo y está conectado con el borde de la foto.
      const fondo = new Uint8Array(n), pila = new Int32Array(n);
      let tope = 0;
      const sembrar = i => { if (tipo[i] && !fondo[i]) { fondo[i] = 1; pila[tope++] = i; } };
      for (let x = 0; x < w; x++) { sembrar(x); sembrar((h - 1) * w + x); }
      for (let y = 0; y < h; y++) { sembrar(y * w); sembrar(y * w + w - 1); }
      // El salto se mide contra el vecino y contra el de 3 px atrás: así tampoco se cuela por una veta
      // clara y delgada dentro del objeto. El fondo seguro admite saltos mayores (textura del papel, vetas de madera).
      const pasar = (i, j, atras) => {
        if (fondo[j] || !tipo[j]) return;
        if (Math.max(salto(j, i), salto(j, atras)) > (tipo[j] === 1 ? tolPaso : tolPaso * 2.5)) return;
        fondo[j] = 1; pila[tope++] = j;
      };
      while (tope) {
        const i = pila[--tope], x = i % w;
        if (x > 0) pasar(i, i - 1, x + 2 < w ? i + 2 : i);
        if (x < w - 1) pasar(i, i + 1, x >= 2 ? i - 2 : i);
        if (i >= w) pasar(i, i - w, i + 2 * w < n ? i + 2 * w : i);
        if (i < n - w) pasar(i, i + w, i >= 2 * w ? i - 2 * w : i);
      }
      for (let i = 0; i < n; i++) fg[i] = fondo[i] ? 0 : 1;
      fg = morfo(morfo(fg, w, h, false), w, h, true);   // abrir 1 px: quita pelusas y hilos sueltos
    }

    // Quedarse con las piezas grandes (el objeto), no con el polvo.
    const lab = new Int32Array(n), areas = [0], pila = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      if (!fg[i] || lab[i]) continue;
      const id = areas.length;
      let tope = 0, a = 0;
      pila[tope++] = i; lab[i] = id;
      while (tope) {
        const k = pila[--tope], x = k % w;
        a++;
        if (x > 0 && fg[k - 1] && !lab[k - 1]) { lab[k - 1] = id; pila[tope++] = k - 1; }
        if (x < w - 1 && fg[k + 1] && !lab[k + 1]) { lab[k + 1] = id; pila[tope++] = k + 1; }
        if (k >= w && fg[k - w] && !lab[k - w]) { lab[k - w] = id; pila[tope++] = k - w; }
        if (k < n - w && fg[k + w] && !lab[k + w]) { lab[k + w] = id; pila[tope++] = k + w; }
      }
      areas.push(a);
    }
    const mayor = areas.reduce((a, b) => Math.max(a, b), 0);
    if (mayor < 50) return null;
    const vale = areas.map(a => a >= mayor * 0.2);
    const alfa = new Float32Array(n);
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let i = 0; i < n; i++) {
      if (!lab[i] || !vale[lab[i]]) continue;
      alfa[i] = 255;
      const x = i % w, y = (i / w) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (o.borde > 0) desenfocarAlfa(alfa, w, h, o.borde);
    const mg = Math.ceil(o.borde) + 2;
    return { alfa, x0: Math.max(0, x0 - mg), y0: Math.max(0, y0 - mg), x1: Math.min(w - 1, x1 + mg), y1: Math.min(h - 1, y1 + mg) };
  }

  // La foto con un leve desenfoque (3×3), para medir saltos sin el grano del sensor ni del JPEG.
  function suavizarRGB(d, w, h) {
    const t = new Float32Array(w * h * 3), r = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
      const a = x > 0 ? x - 1 : x, b = x < w - 1 ? x + 1 : x;
      t[(y * w + x) * 3 + c] = (d[(y * w + a) * 4 + c] + d[(y * w + x) * 4 + c] + d[(y * w + b) * 4 + c]) / 3;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
      const a = y > 0 ? y - 1 : y, b = y < h - 1 ? y + 1 : y;
      r[(y * w + x) * 3 + c] = (t[(a * w + x) * 3 + c] + t[(y * w + x) * 3 + c] + t[(b * w + x) * 3 + c]) / 3;
    }
    return r;
  }

  // Erosión (crecer = false) o dilatación de 1 px, en cruz.
  function morfo(m, w, h, crecer) {
    const r = new Uint8Array(m.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const vec = [m[i], x > 0 ? m[i - 1] : 0, x < w - 1 ? m[i + 1] : 0, y > 0 ? m[i - w] : 0, y < h - 1 ? m[i + w] : 0];
      r[i] = crecer ? (vec.some(Boolean) ? 1 : 0) : (vec.every(Boolean) ? 1 : 0);
    }
    return r;
  }

  function desenfocarAlfa(a, w, h, radio) {
    const ri = Math.floor(radio), fr = radio - ri, norma = 1 / (2 * ri + 1 + 2 * fr);
    const t = new Float32Array(a.length);
    const cx = x => x < 0 ? 0 : x >= w ? w - 1 : x, cy = y => y < 0 ? 0 : y >= h ? h - 1 : y;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -ri; k <= ri; k++) s += a[y * w + cx(x + k)];
      if (fr) s += fr * (a[y * w + cx(x - ri - 1)] + a[y * w + cx(x + ri + 1)]);
      t[y * w + x] = s * norma;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -ri; k <= ri; k++) s += t[cy(y + k) * w + x];
      if (fr) s += fr * (t[cy(y - ri - 1) * w + x] + t[cy(y + ri + 1) * w + x]);
      a[y * w + x] = s * norma;
    }
  }

  function programarRecorte() {
    if (!edPend) edPend = requestAnimationFrame(() => { edPend = 0; recortar(); });
  }

  // Recorta con las perillas actuales y deja el resultado en «corte» (un canvas ya encuadrado).
  function recortar() {
    if (!foto) return;
    const r = recortarFoto(foto, ed);
    corte = null;
    if (r) {
      const { w, d } = foto, cw = r.x1 - r.x0 + 1, ch = r.y1 - r.y0 + 1;
      corte = document.createElement('canvas');
      corte.width = cw; corte.height = ch;
      const x = corte.getContext('2d'), im = x.createImageData(cw, ch);
      for (let y = 0; y < ch; y++) for (let k = 0; k < cw; k++) {
        const i = (r.y0 + y) * w + r.x0 + k, j = (y * cw + k) * 4;
        im.data[j] = d[i * 4]; im.data[j + 1] = d[i * 4 + 1]; im.data[j + 2] = d[i * 4 + 2];
        im.data[j + 3] = foto.alfa ? Math.min(d[i * 4 + 3], r.alfa[i]) : r.alfa[i];
      }
      x.putImageData(im, 0, 0);
      corte.caja = r;
    }
    eGuardar.disabled = !corte;
    if (!corte) eAviso.textContent = 'no se encontró un objeto: prueba con menos recorte';
    else if (eAviso.textContent.startsWith('no se encontró')) eAviso.textContent = '';
    dibujarOriginalEditor();
    dibujarEscalaEditor();
  }

  function lienzo(c) {
    const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const x = c.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, w, h);
    return x;
  }

  // La foto con el fondo quitado sobre un cuadriculado; el original se ve tenue debajo.
  function dibujarOriginalEditor() {
    const x = lienzo(eOriginal), W = eOriginal.width, H = eOriginal.height;
    if (!foto) return;
    const k = Math.min(W / foto.w, H / foto.h), w = foto.w * k, h = foto.h * k, ox = (W - w) / 2, oy = (H - h) / 2;
    const c = 8 * dpr;
    for (let j = 0; j * c < h; j++) for (let i = 0; i * c < w; i++) {
      x.fillStyle = (i + j) % 2 ? '#d9d8d4' : '#f6f5f2';
      x.fillRect(ox + i * c, oy + j * c, Math.min(c, w - i * c), Math.min(c, h - j * c));
    }
    if (!foto.lienzo) {
      foto.lienzo = document.createElement('canvas');
      foto.lienzo.width = foto.w; foto.lienzo.height = foto.h;
      foto.lienzo.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(foto.d), foto.w, foto.h), 0, 0);
    }
    x.globalAlpha = 0.18;
    x.drawImage(foto.lienzo, ox, oy, w, h);
    x.globalAlpha = 1;
    if (corte) x.drawImage(corte, ox + corte.caja.x0 * k, oy + corte.caja.y0 * k, corte.width * k, corte.height * k);
  }

  // El objeto a su tamaño real junto a dos objetos conocidos de la bandeja, sobre el color del disco.
  function dibujarEscalaEditor() {
    const x = lienzo(eEscala), W = eEscala.width, H = eEscala.height;
    x.fillStyle = COL.disco;
    x.fillRect(0, 0, W, H);
    const enBandeja = [...bandeja.querySelectorAll('img')].filter(i => Number(i.dataset.mm) && i.naturalWidth);
    const buscar = re => enBandeja.find(i => re.test(i.getAttribute('src')));
    const refs = [buscar(/domino/), buscar(/lapiz/)].filter(Boolean);
    for (const i of enBandeja) if (refs.length < 2 && !refs.includes(i)) refs.push(i);
    const dim = (iw, ih, mm) => { const k = mm / Math.max(iw, ih); return { w: iw * k, h: ih * k }; };
    const items = [];
    if (refs[0]) items.push({ img: refs[0], mm: Number(refs[0].dataset.mm), ...dim(refs[0].naturalWidth, refs[0].naturalHeight, Number(refs[0].dataset.mm)) });
    if (corte) items.push({ img: corte, mm: ed.tam, nuevo: true, ...dim(corte.width, corte.height, ed.tam) });
    if (refs[1]) items.push({ img: refs[1], mm: Number(refs[1].dataset.mm), ...dim(refs[1].naturalWidth, refs[1].naturalHeight, Number(refs[1].dataset.mm)) });
    if (!items.length) return;
    // Escala fija (no cambia al girar la perilla de tamaño): caben las referencias y el objeto a 260 mm.
    // Cada objeto ocupa lo que mida, o lo que mida su etiqueta si es más ancha.
    x.font = `${10 * dpr}px ui-monospace, Menlo, monospace`;
    x.textAlign = 'center';
    const HUECO = 12 * dpr;
    for (const it of items) {
      it.texto = `${it.nuevo ? 'nuevo' : (it.img.getAttribute('src') || '').split('/').pop().replace(/\.\w+$/, '').replace(/-\d+$/, '')} ${Math.round(it.mm)} mm`;
      it.tw = x.measureText(it.texto).width;
    }
    const ref = items.filter(i => !i.nuevo);
    const fijo = ref.reduce((s, i) => s + i.tw, 0) + HUECO * (items.length + 1);
    const k = Math.min((W - fijo) / (ref.reduce((s, i) => s + i.w, 0) + 260), (H - 28 * dpr) / 270);
    const ancho = it => Math.max(it.w * k, it.tw);
    const total = items.reduce((s, i) => s + ancho(i), 0) + HUECO * (items.length - 1);
    let cx = (W - total) / 2;
    const base = H - 22 * dpr;
    for (const it of items) {
      const w = it.w * k, h = it.h * k, centro = cx + ancho(it) / 2;
      x.save();
      x.shadowColor = 'rgba(20, 20, 18, .35)';
      x.shadowBlur = 5 * k; x.shadowOffsetX = 2 * k; x.shadowOffsetY = 3 * k;
      x.drawImage(it.img, centro - w / 2, base - h, w, h);
      x.restore();
      x.fillStyle = it.nuevo ? COL.acento : 'rgba(29,29,27,.7)';
      x.fillText(it.texto, centro, H - 8 * dpr);
      cx += ancho(it) + HUECO;
    }
  }

  const aBase64 = blob => new Promise((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = mal;
    r.readAsDataURL(blob);
  });

  // Se guarda en assets/ a través de servidor.py (y la foto original en originales/).
  // Sin servidor.py (Live Server, GitHub Pages) el objeto queda en la bandeja solo por esta sesión.
  async function guardarObjeto() {
    if (!corte) return;
    eGuardar.disabled = true;
    const blob = await new Promise(ok => corte.toBlob(ok, 'image/png'));
    const nombre = nombreArchivo(eNombre.value || 'objeto');
    const mm = ed.tam;
    let img;
    try {
      const cuerpo = { nombre, mm, png: await aBase64(blob) };
      if (foto.archivo.size < 25e6 && /^(jpe?g|png|webp|heic|heif|gif|bmp|tiff?)$/.test(foto.ext)) {
        cuerpo.original = await aBase64(foto.archivo);
        cuerpo.ext = foto.ext;
      }
      const r = await fetch('guardar-asset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
      if (!r.ok) throw new Error(r.status);
      const res = await r.json();
      img = agregarABandeja(encodeURI(res.src), res.mm);
      avisar(`«${res.src.split('/').pop()}» guardado en assets/ (${res.mm} mm)`);
    } catch (_) {
      img = agregarABandeja(URL.createObjectURL(blob), mm);
      avisar('sin servidor.py el objeto queda en la bandeja solo por esta sesión');
    }
    img.scrollIntoView({ block: 'nearest' });
    cerrarEditor();
  }

  function cerrarEditor() {
    foto = null; corte = null;
    if (editor.open) editor.close();
  }

  editor.addEventListener('close', () => { foto = null; corte = null; setTimeout(siguienteFoto, 0); });
  eGuardar.addEventListener('click', guardarObjeto);
  $('#eCancelar').addEventListener('click', cerrarEditor);
  eNombre.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); guardarObjeto(); } });

  soltar.addEventListener('click', () => archivo.click());
  archivo.addEventListener('change', () => { encolarFotos([...archivo.files]); archivo.value = ''; });
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => { e.preventDefault(); encolarFotos([...e.dataTransfer.files]); });

  // ── Inicio ──
  for (const def of AJUSTES) {
    ajustes.append(crearPerilla(def, aj, id => {
      if (id === 'saturacion' || id === 'matiz') actualizarMatriz();
      if (id !== 'ruido' && id !== 'umbral') fondoSucio = true;
    }));
  }
  actualizarMatriz();
  elegir(crearDisco());
  listarPresets();
  try { for (const p of JSON.parse(localStorage.getItem(CLAVE_PANELES)) || []) if (PANELES.includes(p)) plegar(p, true); } catch (_) {}
  for (const p of PANELES) plegar(p, document.body.classList.contains('sin-' + p));
  new ResizeObserver(ajustar).observe(contenedor);
  ajustar();
  cargarAssets();
  requestAnimationFrame(cuadro);
})();
