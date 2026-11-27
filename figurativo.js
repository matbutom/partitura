// Voces figurativas de Partitura: cada objeto suena a sí mismo (escucha causal) y a la vez canta en la escala.
//
// Modelo excitador–resonador: el gesto del objeto (un golpe, un raspado, un corte, una puntada) excita
// dos bancos de resonancias: uno figurativo (su material: piedra, plástico, acero…) y uno afinado
// (las notas que la cámara le da por su tamaño y su color). La perilla «afinación» reparte el gesto entre
// los dos: en 0 es la escucha causal (el objeto tal cual), en 1 el objeto se vuelve instrumento.
//
// Los objetos se reparten según la tipología de Schaeffer:
//   impulsivos  (piedra, dominó, fósforo quemado): una nota al cruzar la línea de lectura;
//   iterativos  (reloj, cortahilachas): un pulso o un arpegio mientras la cámara los ve, al tempo del disco;
//   sostenidos  (fósforo, cortacartón, lápiz, concha): un gesto que dura lo que el objeto tarda en cruzar
//               el cuadro; el disco es la mano.
//
// Es la versión en tiempo real de los prototipos de sonidos/objetos.py. Corre como AudioWorklet en el
// navegador y también en Node (para medirla sin escucharla).

const SR = typeof sampleRate !== 'undefined' ? sampleRate : 48000;
const TAU = Math.PI * 2;

// ── Herramientas ──
function azar(semilla) {                       // mulberry32: el mismo objeto suena igual cada vez
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const entre = (r, a, b) => a + (b - a) * r();
const gauss = r => (r() + r() + r() + r() - 2) * 1.7320508;
const limitar = (x, a, b) => Math.min(b, Math.max(a, x));
const suave = x => { x = limitar(x, 0, 1); return x * x * (3 - 2 * x); };

// Una resonancia: frecuencia (Hz), caída (s, a 1/e) y amplitud de su respuesta a un impulso.
class Modo {
  constructor(f, tau, amp) { this.y1 = 0; this.y2 = 0; this.fijar(f, tau, amp); }
  fijar(f, tau, amp) {
    f = Math.min(f, SR * 0.45);
    const r = Math.exp(-1 / (Math.max(tau, 1e-4) * SR)), w = TAU * f / SR;
    this.b0 = amp * Math.sin(w); this.a1 = -2 * r * Math.cos(w); this.a2 = r * r;
  }
  paso(x) {
    const y = this.b0 * x - this.a1 * this.y1 - this.a2 * this.y2;
    this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

class Banco {
  constructor(modos) { this.m = modos; }
  paso(x) { let s = 0; for (let i = 0; i < this.m.length; i++) s += this.m[i].paso(x); return s; }
}

// Filtro de dos polos (pasa banda, bajos o altos).
class Filtro {
  constructor(tipo, f, q = 0.707) { this.x1 = this.x2 = this.y1 = this.y2 = 0; this.fijar(tipo, f, q); }
  fijar(tipo, f, q) {
    const w = TAU * Math.min(f, SR * 0.45) / SR, al = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + al;
    let b0, b1, b2;
    if (tipo === 'bp') { b0 = al; b1 = 0; b2 = -al; }
    else if (tipo === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; }
    else { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
  }
  paso(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}
const banda = (f1, f2) => { const c = Math.sqrt(f1 * f2); return new Filtro('bp', c, c / (f2 - f1)); };

// Una allure irregular: valores al azar unidos suavemente, `hz` por segundo.
class Deriva {
  constructor(hz, r) { this.r = r; this.d = hz / SR; this.f = 0; this.a = gauss(r); this.b = gauss(r); }
  paso() {
    this.f += this.d;
    if (this.f >= 1) { this.f -= 1; this.a = this.b; this.b = gauss(this.r); }
    return this.a + (this.b - this.a) * this.f * this.f * (3 - 2 * this.f);
  }
}

// Un racimo de modos inarmónicos (materiales irregulares).
function racimo(r, f0, fmax, paso, q, inclinacion, maximo) {
  const m = [];
  for (let f = f0; f < fmax && m.length < maximo; f *= entre(r, paso[0], paso[1])) {
    m.push(new Modo(f, entre(r, q[0], q[1]) / (Math.PI * f), entre(r, 0.3, 1) * Math.pow(f / f0, inclinacion)));
  }
  return new Banco(m);
}

// Un banco afinado: para cada nota [frecuencia, peso], sus parciales (proporciones) con caídas más cortas arriba.
function afinado(notas, proporciones, tau1, amps) {
  const m = [];
  for (const [f, peso] of notas) {
    if (!(f > 0) || !(peso > 0)) continue;
    proporciones.forEach((p, i) => m.push(new Modo(f * p, tau1 / (1 + 1.6 * i), peso * amps[i])));
  }
  return new Banco(m);
}

function pulso(buf, i0, n, amp) {             // un golpe: medio seno de n muestras
  for (let i = 0; i < n && i0 + i < buf.length; i++) buf[i0 + i] += amp * Math.sin(Math.PI * i / n);
}

const BARRA = [1, 2.756, 5.404];               // modos de una barra libre (litófono, marimba)
const MARIMBA = [1, 4, 10];                    // una barra afinada a mano: sus parciales caen en octavas
const PLACA = [1, 1.73, 2.33, 3.91, 4.11, 5.84];

// Las notas que el objeto puede cantar: la suya, la de su color y la octava.
function acordeDe(m) {
  const n = [[m.f, 1]];
  if (m.f2 > 0) n.push([m.f2, 0.35 + 0.5 * m.k]);
  return n;
}

// ── Impulsivos: suenan una vez, al cruzar la línea ──
class Golpe {
  constructor(m) {
    this.r = azar(m.semilla || 1);
    this.afin = limitar(m.afin, 0, 1);
    this.g = (GANANCIA[m.voz] || 1) * (0.55 + 0.45 * (m.g ?? 1));
    this.i = 0; this.pico = 1; this.vivo = true; this.pan = 0;
  }
  extra() { return 0; }
  paso() {
    const x = this.i < this.exc.length ? this.exc[this.i] : 0;
    this.i++;
    const y = ((1 - this.afin) * this.fig.paso(x) * this.gf + this.afin * this.ton.paso(x) * this.gt + this.extra()) * this.g;
    const a = Math.abs(y);
    this.pico = a > this.pico ? a : this.pico * 0.9997;
    if (this.i > this.exc.length + 4800 && this.pico < 2e-5) this.vivo = false;
    return y;
  }
}

// Piedra: un choque pesado y sin nota que, afinado, se vuelve litófono.
class Piedra extends Golpe {
  constructor(m) {
    super(m);
    const r = this.r, esc = limitar(m.d / 70, 0.4, 2.5);
    this.exc = new Float32Array(Math.round(SR * 0.06));
    const nc = Math.max(2, Math.round((0.00018 + 0.00022 * (1 - m.luz)) * Math.pow(esc, 0.6) * SR));
    pulso(this.exc, 0, nc, 1);
    if (r() < 0.6) pulso(this.exc, Math.round(SR * entre(r, 0.025, 0.045) * Math.pow(esc, -0.3)), nc, entre(r, 0.06, 0.15));
    this.fig = racimo(r, 900 / esc * entre(r, 0.9, 1.1), 14000, [1.05, 1.22], [6, 20], 1 + 0.4 * m.luz, 22);
    this.ton = afinado(acordeDe(m), BARRA, limitar(0.2 + m.d / 300, 0.2, 0.7), [1, 0.3, 0.12]);
    this.gf = 0.0044; this.gt = 0.032;
    this.sordo = new Filtro('lp', 260 * Math.pow(esc, -0.6), 0.8);
    this.sordoEnv = 1; this.sordoCae = Math.exp(-1 / (0.010 * Math.pow(esc, 0.4) * SR));
  }
  extra() { this.sordoEnv *= this.sordoCae; return this.sordo.paso((Math.random() * 2 - 1) * this.sordoEnv) * 0.25; }
}

// Dominó: un clac de plástico duro que, afinado, se vuelve marimba.
class Domino extends Golpe {
  constructor(m) {
    super(m);
    const r = this.r, esc = limitar(m.d / 45, 0.4, 2.5);
    this.exc = new Float32Array(Math.round(SR * 0.01));
    pulso(this.exc, 0, Math.max(2, Math.round((0.00006 + 0.0001 * (1 - m.luz)) * SR)), 1);
    const f0 = 2600 / esc * entre(r, 0.96, 1.04);
    const barra = BARRA.map((p, i) => new Modo(f0 * p, entre(r, 18, 35) / (Math.PI * f0 * p), [1, 0.7, 0.4][i]));
    this.fig = new Banco(barra.concat(racimo(r, f0 * 0.7, 15000, [1.04, 1.2], [5, 12], -0.3, 10).m));
    this.ton = afinado(acordeDe(m), MARIMBA, limitar(0.15 + m.d / 400, 0.15, 0.45), [1, 0.25, 0.08]);
    this.gf = 0.039; this.gt = 0.113;
  }
}

// Fósforo quemado: un crujido de carbón y la ceniza; afinado, apenas un brillo de la nota (sigue siendo ruido).
class Quemado extends Golpe {
  constructor(m) {
    super(m);
    const r = this.r;
    this.afin *= 0.5;
    this.exc = new Float32Array(Math.round(SR * 0.5));
    let t = 0.004;
    for (let i = 0, n = 3 + Math.floor(r() * 5); i < n; i++) {
      pulso(this.exc, Math.round(t * SR), 3 + Math.floor(r() * 4), entre(r, 0.3, 1));
      t += -Math.log(1 - r()) * 0.005;
    }
    for (let tc = 0.03; tc < 0.45;) {                       // la ceniza, cada vez más escasa
      tc += -Math.log(1 - r()) / (140 * Math.exp(-(tc - 0.03) / 0.12) + 4);
      const i = Math.round(tc * SR);
      if (i < this.exc.length) this.exc[i] += entre(r, 0.02, 0.15) * (r() < 0.5 ? -1 : 1);
    }
    this.fig = racimo(r, 1400 * limitar(15 / m.d, 0.5, 2), 9000, [1.04, 1.2], [3, 9], -0.2 - 0.5 * (1 - m.luz), 14);
    this.ton = afinado(acordeDe(m), [1, 2], 0.05, [1, 0.4]);
    this.gf = 0.12; this.gt = 0.05;
    this.alto = new Filtro('hp', 1500);
  }
  extra() { return this.alto.paso(this.i < this.exc.length ? this.exc[this.i - 1] : 0) * 0.3; }
}

// ── Persistentes: viven mientras la cámara ve el objeto ──
class Persistente {
  constructor(m) {
    this.r = azar(m.semilla || 1);
    this.m = m; this.voz = m.voz;
    this.presencia = 0; this.objetivo = 1; this.vivo = true;
    this.pos = m.pos; this.pan = 0;
    this.sube = 1 - Math.exp(-1 / (0.05 * SR)); this.baja = 1 - Math.exp(-1 / ((this.suelta || 0.6) * SR));
    this.g = GANANCIA[m.voz] || 1;
  }
  actualizar(m) { this.m = m; this.objetivo = 1; }
  soltar() { this.objetivo = 0; }
  // Lo común a todos: la presencia (entra y sale suave), la posición en el cuadro (suavizada) y la muerte.
  marco() {
    this.presencia += (this.objetivo - this.presencia) * (this.objetivo > this.presencia ? this.sube : this.baja);
    this.pos += (this.m.pos - this.pos) * 0.0015;
    this.pan = limitar(this.pos * 2 - 1, -1, 1) * 0.6;
    if (this.objetivo === 0 && this.presencia < 1e-4) this.vivo = false;
    return this.presencia;
  }
  get afin() { return limitar(this.m.afin, 0, 1); }
  get T() { return this.m.T > 0 && isFinite(this.m.T) ? this.m.T : 0; }
}

// Reloj: el pulso del disco. Mientras la cámara lo ve, su tic-tac divide la vuelta en partes iguales;
// afinado, cada tic suena en su nota, como unas claves.
class Reloj extends Persistente {
  constructor(m) {
    super(m);
    const r = this.r, esc = limitar(70 / m.d, 0.5, 2);
    this.fig = new Banco(PLACA.map(p => {
      const f = 5200 * esc * p * entre(r, 0.97, 1.03);
      return new Modo(f, entre(r, 4, 12) / (Math.PI * f), entre(r, 0.4, 1) * Math.pow(p, -0.8 + 0.6 * m.luz));
    }));
    this.cuerpo = new Modo(1900 * esc, 0.0012, 1);
    this.alto = new Filtro('hp', 2500);
    this.t = 0; this.siguiente = Math.round(SR * 0.02); this.latido = 0; this.clics = [];
    this.afinar(m);
  }
  afinar(m) {
    const f = m.f > 1500 ? m.f / 4 : m.f > 750 ? m.f / 2 : m.f;   // el tic afinado vive en el medio
    this.notaF = m.f;
    this.ton = afinado([[f * 2, 1]], BARRA, 0.06, [1, 0.3, 0.1]);
  }
  actualizar(m) { super.actualizar(m); if (m.f !== this.notaF) this.afinar(m); }
  paso() {
    const pres = this.marco();
    if (this.t >= this.siguiente) {
      const lado = this.latido % 2, acento = this.latido % 4 === 0 ? 1.25 : 1;
      const clics = lado === 0 ? [[0, 0.3], [0.0024, 1], [0.0068, 0.55]] : [[0, 0.25], [0.0031, 0.85], [0.0059, 0.7]];
      for (const [dt, a] of clics) this.clics.push([this.t + Math.round(dt * SR), a * acento * entre(this.r, 0.85, 1.15)]);
      const T = this.T, n = T ? Math.max(4, Math.round(T * 5)) : 0;
      this.siguiente = this.t + Math.round((n ? T / n : 0.2) * SR * (1 + gauss(this.r) * 0.0015));
      this.latido++;
    }
    let x = 0;
    for (let i = this.clics.length - 1; i >= 0; i--) {
      if (this.clics[i][0] === this.t) { x += this.clics[i][1]; this.clics.splice(i, 1); }
    }
    this.t++;
    const e = this.alto.paso(x), af = this.afin;
    const fig = this.fig.paso(e) * 0.059 + this.cuerpo.paso(e) * 0.015 + e * 0.245;
    return ((1 - af) * fig + af * this.ton.paso(e) * 1.44) * pres * this.g;
  }
}

// Cortahilachas: un arpegio. En cada puntada el hilo se tensa (un leve frote) y se corta como una cuerda
// pulsada; afinado, cada hilo es una nota del acorde y suena más largo.
class Cuerda {
  constructor(f, amort, r) {
    const largo = SR / f - 0.5;                       // el promedio de dos muestras agrega media muestra
    this.N = Math.max(2, Math.floor(largo - 0.1));
    const d = largo - this.N;                         // el resto, con un filtro pasa todo (afinación fina)
    this.c = (1 - d) / (1 + d); this.x1 = 0; this.y1 = 0;
    this.buf = new Float32Array(this.N);
    let media = 0;
    for (let i = 0; i < this.N; i++) { this.buf[i] = r() * 2 - 1; media += this.buf[i]; }
    media /= this.N;
    for (let i = 0; i < this.N; i++) this.buf[i] -= media;
    this.i = 0; this.g = amort; this.vida = Math.round(SR * 2);
  }
  paso() {
    const k = this.i % this.N, k1 = (k + 1) % this.N, y = this.buf[k];
    const prom = this.g * 0.5 * (this.buf[k] + this.buf[k1]);
    const ap = this.c * prom + this.x1 - this.c * this.y1;
    this.x1 = prom; this.y1 = ap;
    this.buf[k] = ap;
    this.i++; this.vida--;
    return y;
  }
}

class Hilachas extends Persistente {
  constructor(m) {
    super(m);
    this.t = 0; this.siguiente = Math.round(SR * 0.03); this.cuerdas = []; this.frotes = []; this.nota = 0;
    this.banda = new Filtro('bp', 4500, 1.2);
    this.tic = [new Modo(7200, 0.0012, 1), new Modo(11300, 0.0008, 0.5)];
  }
  notas() {
    const m = this.m, f2 = m.f2 > 0 ? m.f2 : m.f * 1.5;
    let base = [m.f, f2, m.f * 2, f2 * 2];
    return base.map(f => { while (f > 1200) f /= 2; while (f < 220) f *= 2; return f; });
  }
  paso() {
    const pres = this.marco(), r = this.r;
    if (this.t >= this.siguiente) {
      const T = this.T, n = T ? Math.max(6, Math.round(T * 10)) : 0, rejilla = n ? T / n : 0.1;
      this.siguiente = this.t + Math.round(rejilla * SR * (r() < 0.65 ? 1 : 2));
      if (this.objetivo > 0) {
        const tension = Math.round(SR * entre(r, 0.015, 0.035));
        this.frotes.push([this.t, tension]);
        const notas = this.notas();
        const f = r() < this.afin ? notas[this.nota++ % notas.length] : entre(r, 900, 2200) * Math.pow(100 / Math.max(this.m.d * 2.5, 20), 0.3);
        const amort = 0.88 + 0.105 * this.afin;
        this.cuerdas.push({ inicio: this.t + tension, c: null, f, amort, a: entre(r, 0.6, 1) });
        if (this.cuerdas.length > 6) this.cuerdas.shift();
      }
    }
    let e = 0;
    for (let i = this.frotes.length - 1; i >= 0; i--) {         // el hilo se tensa: un frote que crece
      const [t0, n] = this.frotes[i], u = (this.t - t0) / n;
      if (u >= 1) { this.frotes.splice(i, 1); continue; }
      if (r() < u * 2500 / SR) e += -Math.log(1 - r());
    }
    let y = this.banda.paso(e) * 0.08;
    for (let i = this.cuerdas.length - 1; i >= 0; i--) {
      const c = this.cuerdas[i];
      if (this.t < c.inicio) continue;
      if (!c.c) {
        c.c = new Cuerda(c.f, c.amort, r);
        const ac = 0.15 + 0.2 * this.m.luz;
        this.tic[0].y1 += ac; this.tic[1].y1 += ac * 0.5;          // el tic de la cuchilla
      }
      y += c.c.paso() * c.a * 0.35;
      if (c.c.vida <= 0) this.cuerdas.splice(i, 1);
    }
    y += (this.tic[0].paso(0) + this.tic[1].paso(0)) * 0.3;
    this.t++;
    return y * pres * this.g;
  }
}

// Fósforo: raspa al acercarse a la línea, estalla al cruzarla y su llama queda encendida mientras se ve;
// afinada, la llama canta la nota y su quinta.
class Fosforo extends Persistente {
  constructor(m) {
    super(m);
    const r = this.r;
    this.suelta = 0.9; this.baja = 1 - Math.exp(-1 / (0.9 * SR));
    this.raspa = banda(1800, 9000); this.chispa = new Filtro('hp', 3000);
    this.lamido = [new Filtro('lp', 180), new Filtro('lp', 180)];
    this.siseo = banda(1200, 2200 + 1800 * m.luz);
    this.temblor = [new Deriva(7, r), new Deriva(23, r)];
    this.encendido = false; this.tEst = 0; this.zEst = 0; this.llama = 0; this.chispas = 0;
    this.afinar(m);
  }
  afinar(m) {
    this.notaF = m.f;
    const f2 = m.f2 > 0 ? m.f2 : m.f * 1.5;
    this.ton = afinado([[m.f, 1], [f2, 0.6], [m.f * 2, 0.35]], [1], limitar(0.3 + m.d / 200, 0.3, 0.8), [1]);
  }
  actualizar(m) { super.actualizar(m); if (m.f !== this.notaF) this.afinar(m); }
  paso() {
    const pres = this.marco(), r = this.r, p = this.pos;
    let y = 0;
    if (!this.encendido) {                              // raspa: más rápido a medida que se acerca a la línea
      const v = suave((p - 0.25) / 0.23);
      if (v > 0) {
        y += this.raspa.paso(r() < v * 2500 / SR ? Math.min(4, -Math.log(1 - r())) : 0) * 1.2;
      }
      if (p >= 0.48) { this.encendido = true; this.tEst = 0; this.chispas = 20; }
    }
    if (this.encendido) {
      const te = this.tEst++ / SR;
      if (te < 0.45) {                                  // el estallido: se abre y se cierra
        const env = Math.min(te / 0.003, 1) * Math.exp(-te / 0.09);
        const fc = 1500 + (7500 + 2000 * this.m.luz) * Math.exp(-te / 0.07);
        this.zEst += (1 - Math.exp(-TAU * fc / SR)) * ((Math.random() * 2 - 1) - this.zEst);
        y += this.zEst * env * 1.6;
        if (this.chispas > 0 && r() < 12 / SR * (1 + 10 * Math.exp(-te / 0.08))) {
          this.chispas--; y += this.chispa.paso(entre(r, 0.2, 0.7)) * 2;
        } else y += this.chispa.paso(0) * 2;
      }
      this.llama += ((te > 0.05 ? 1 : 0) - this.llama) * (1 / (0.15 * SR));
      const temblor = Math.max(0.1, 1 + 0.45 * this.temblor[0].paso() + 0.2 * this.temblor[1].paso());
      const n = Math.random() * 2 - 1;
      const fig = (this.lamido[1].paso(this.lamido[0].paso(n)) * 0.9 + this.siseo.paso(n) * 0.06) * 1.35;
      const af = this.afin;
      y += ((1 - af) * fig + af * this.ton.paso(n) * 0.0012) * temblor * this.llama;
    }
    return y * pres * this.g;
  }
}

// Cortacartón: el corte dura lo que el objeto tarda en cruzar el cuadro. La hoja rompe fibras y cruza las
// ondas del cartón (el «krrrr»); afinado, el corte canta en la nota.
class Cortacarton extends Persistente {
  constructor(m) {
    super(m);
    const r = this.r, fuerza = limitar(Math.sqrt(m.d / 45), 0.6, 1.6);
    this.fibras = banda(600, 3800 + 2500 * m.luz);
    this.roce = banda(780, 3800 + 2500 * m.luz);
    this.lamina = racimo(r, 750 / fuerza, 9000, [1.15, 1.5], [2, 5], -0.3, 8);
    this.alto = new Filtro('hp', 200);
    this.temblor = new Deriva(14, r); this.fase = 0; this.rapido = 0; this.lento = 0;
    this.afinar(m);
  }
  afinar(m) {
    this.notaF = m.f;
    this.ton = afinado(acordeDe(m).concat([[m.f * 2, 0.4]]), [1], 0.2, [1]);
  }
  actualizar(m) { super.actualizar(m); if (m.f !== this.notaF) this.afinar(m); }
  paso() {
    const pres = this.marco(), r = this.r;
    const u = (this.pos - 0.15) / 0.7;
    const vel = u > 0 && u < 1 ? Math.pow(Math.sin(Math.PI * u), 1.1) * Math.max(0.3, 1 + 0.18 * this.temblor.paso()) : 0;
    let f = 0;
    if (vel > 0 && r() < vel * 6000 / SR) f = Math.min(2.5, Math.abs(gauss(r))) * vel;
    this.fase += TAU * vel * 62.9 / SR;
    const onda = Math.pow(0.5 + 0.5 * Math.cos(this.fase), 2), h = Math.pow(Math.min(vel, 1), 1.5);
    f *= 1 - 0.6 * h + 1.2 * h * onda;
    let x = this.fibras.paso(f) + this.roce.paso(Math.random() * 2 - 1) * vel * 0.06;
    x += this.lamina.paso(x) * 0.02;
    const af = this.afin;
    let y = this.alto.paso((1 - af) * x + af * this.ton.paso(x) * 0.0174);
    // Sin golpes: si un instante sube más de 6 dB sobre los 30 ms que lo rodean, se baja (como en el prototipo).
    const y2 = y * y;
    this.rapido += (y2 - this.rapido) * 0.02; this.lento += (y2 - this.lento) * 0.0007;
    y *= Math.min(1, 2 * Math.sqrt(this.lento / (this.rapido + 1e-12)));
    return y * pres * this.g;
  }
}

// Lápiz: escribe su propio contorno. Recorre la silueta que lee la cámara (dos vueltas mientras cruza):
// donde el borde se aleja del centro el trazo va rápido, donde se acerca se levanta. Afinado, el roce
// toma el color de su acorde.
class Lapiz extends Persistente {
  constructor(m) {
    super(m);
    const r = this.r;
    this.roce = banda(900, 3000 + 2600 * m.luz);
    this.brillo = new Filtro('hp', (3000 + 2600 * m.luz) * 0.8);
    this.textura = banda(2000, 4000 + 2600 * m.luz);
    this.cuerpo = [new Modo(450, 3 / (Math.PI * 450), 1), new Modo(1100, 3 / (Math.PI * 1100), 0.6)];
    this.curvas = new Deriva(9, r); this.vel = 0;
    this.afinar(m);
  }
  afinar(m) {
    this.notaF = m.f;
    this.ton = afinado(acordeDe(m).concat([[m.f * 2, 0.5]]), [1], 0.1, [1]);
  }
  actualizar(m) { super.actualizar(m); if (m.f !== this.notaF) this.afinar(m); }
  paso() {
    const pres = this.marco(), r = this.r, rad = this.m.radios;
    const u = (this.pos - 0.1) / 0.8;
    let objetivo = 0;
    if (rad && u > 0 && u < 1) {
      const k = Math.floor(u * rad.length * 2) % rad.length;
      const a = rad[k];                                   // radios normalizados a 1
      objetivo = a < 0.55 ? 0 : Math.pow((a - 0.55) / 0.45, 0.7);
    }
    this.vel += (objetivo * Math.max(0.25, 1 + 0.35 * this.curvas.paso()) - this.vel) * 0.004;
    const v = this.vel, luz = this.m.luz;
    const n = Math.random() * 2 - 1;
    let x = this.roce.paso(n) * v + this.brillo.paso(n) * Math.pow(v, 1.5) * 0.25 * luz;
    if (r() < v * 16000 / SR) x += this.textura.paso(Math.abs(gauss(r))) * 0.05; else x += this.textura.paso(0) * 0.05;
    x += (this.cuerpo[0].paso(x) + this.cuerpo[1].paso(x)) * 0.01;
    const af = this.afin;
    return ((1 - af) * x + af * this.ton.paso(x) * 0.028) * pres * this.g;
  }
}

// Concha: el mar. El ruido del cuarto pasa por la cavidad; afinada, la cavidad resuena en el acorde
// y el mar canta. Las olas duran una fracción de la vuelta del disco.
class Concha extends Persistente {
  constructor(m) {
    super(m);
    const r = this.r;
    this.suelta = 1.5; this.baja = 1 - Math.exp(-1 / (1.5 * SR));
    const f0 = 480 * limitar(120 / m.d, 0.4, 3);
    this.cavidad = new Banco([1, 1.85, 2.9, 4.3, 6.1].map((p, i) => {
      const f = f0 * p * entre(r, 0.95, 1.05);
      return new Modo(f, entre(r, 6, 11) / (Math.PI * f), [1, 0.8, 0.55, 0.4, 0.25 + 0.2 * m.luz][i]);
    }));
    this.grave = new Filtro('lp', 200);
    this.rosa = [0, 0, 0]; this.olas = new Deriva(0.22, r);
    this.afinar(m);
  }
  afinar(m) {
    this.notaF = m.f;
    const f2 = m.f2 > 0 ? m.f2 : m.f * 1.5;
    this.ton = afinado([[m.f, 1], [m.f * 1.5, 0.6], [m.f * 2, 0.45], [f2, 0.5]], [1], 0.6, [1]);
  }
  actualizar(m) {
    super.actualizar(m);
    if (m.f !== this.notaF) this.afinar(m);
    const T = this.T;
    this.olas.d = 1 / limitar(T ? T / 4 : 4, 2, 6) / SR;
  }
  paso() {
    const pres = this.marco();
    const w = Math.random() * 2 - 1, b = this.rosa;               // ruido rosa (Kellet, versión corta)
    b[0] = 0.99765 * b[0] + w * 0.0990460; b[1] = 0.96300 * b[1] + w * 0.2965164; b[2] = 0.57000 * b[2] + w * 1.0526913;
    const rosa = (b[0] + b[1] + b[2] + w * 0.1848) * 0.2;
    const olas = 0.55 + 0.45 * limitar(this.olas.paso(), -1.5, 1.5) / 1.5;
    const cruce = Math.pow(Math.max(0, Math.sin(Math.PI * limitar(this.pos, 0, 1))), 0.7);
    const fig = this.cavidad.paso(rosa) * 0.05 + this.grave.paso(rosa) * 0.15;
    const af = this.afin;
    return ((1 - af) * fig + af * this.ton.paso(rosa) * 0.0051) * olas * (0.35 + 0.65 * cruce) * pres * this.g;
  }
}

// Ganancia de cada voz, para que todas suenen parejas (calibrada midiendo cada una).
const GANANCIA = {
  piedra: 1, domino: 1, quemado: 0.68, reloj: 1, cortahilachas: 1,
  fosforo: 0.27, cortacarton: 0.9, lapiz: 0.45, concha: 0.5,
};

const GOLPES = { piedra: Piedra, domino: Domino, quemado: Quemado };
const PERSISTENTES = { reloj: Reloj, cortahilachas: Hilachas, fosforo: Fosforo, cortacarton: Cortacarton, lapiz: Lapiz, concha: Concha };
const MAX_GOLPES = 24;

const Base = typeof AudioWorkletProcessor !== 'undefined' ? AudioWorkletProcessor : class { constructor() { this.port = { onmessage: null }; } };

class Figurativas extends Base {
  constructor() {
    super();
    this.v = new Map();
    this.n = 0;
    this.port.onmessage = e => this.mensaje(e.data);
  }
  mensaje(m) {
    if (m.t === 'golpe') {
      const C = GOLPES[m.voz];
      if (!C) return;
      this.v.set('g' + this.n++, new C(m));
      let golpes = 0;
      for (const [id, o] of this.v) if (o instanceof Golpe && ++golpes > MAX_GOLPES) this.v.delete(id);
    } else if (m.t === 'fig') {
      let o = this.v.get(m.id);
      if (o && o.voz !== m.voz) {                     // la cámara cambió de opinión: la voz vieja se va sola
        o.soltar(); this.v.delete(m.id); this.v.set('x' + this.n++, o); o = null;
      }
      if (!o) {
        const C = PERSISTENTES[m.voz];
        if (!C) return;
        this.v.set(m.id, new C(m));
      } else o.actualizar(m);
    } else if (m.t === 'off') {
      const o = this.v.get(m.id);
      if (o && o.soltar) { o.soltar(); this.v.delete(m.id); this.v.set('x' + this.n++, o); }
    } else if (m.t === 'todo-off') {
      for (const o of this.v.values()) if (o.soltar) o.soltar();
    }
  }
  process(_i, outs) {
    const L = outs[0][0], R = outs[0][1];
    if (!L) return true;
    L.fill(0); if (R) R.fill(0);
    for (const [id, o] of this.v) {
      const izq = Math.cos((o.pan + 1) * Math.PI / 4), der = Math.sin((o.pan + 1) * Math.PI / 4);
      for (let i = 0; i < L.length; i++) {
        const s = o.paso();
        L[i] += s * izq;
        if (R) R[i] += s * der;
      }
      if (!o.vivo) this.v.delete(id);
    }
    return true;
  }
}

if (typeof registerProcessor === 'function') registerProcessor('figurativas', Figurativas);
else if (typeof module !== 'undefined') module.exports = { Figurativas, GOLPES, PERSISTENTES, GANANCIA, SR };
