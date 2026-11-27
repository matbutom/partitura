// Reglas de traducción: de lo que ve la cámara a sonido.
// La cámara entrega cuatro cosas de cada objeto: su contorno, su tamaño, su luminosidad y su color.

const Reglas = {

  // 1. Timbre: el contorno se vuelve la onda.
  // La cámara mide, en 256 direcciones, hasta dónde llega el objeto desde su centro.
  // Ese recorrido se repite cientos de veces por segundo: x → canal izquierdo, y → canal derecho.
  // Un círculo da un tono puro; las esquinas y las puntas agregan armónicos.
  // En un osciloscopio en modo X-Y, el sonido vuelve a dibujar la silueta.
  onda(radios) {
    const n = radios.length;
    const x = new Float32Array(n);
    const y = new Float32Array(n);
    let mx = 0, my = 0;
    for (let i = 0; i < n; i++) {
      const angulo = (i + 0.5) / n * 2 * Math.PI - Math.PI;
      x[i] = radios[i] * Math.cos(angulo);
      y[i] = -radios[i] * Math.sin(angulo);
      mx += x[i];
      my += y[i];
    }
    // Se centra la onda (sin desplazamiento DC) y se normaliza.
    mx /= n; my /= n;
    let pico = 1e-9;
    for (let i = 0; i < n; i++) {
      x[i] -= mx; y[i] -= my;
      pico = Math.max(pico, Math.abs(x[i]), Math.abs(y[i]));
    }
    for (let i = 0; i < n; i++) { x[i] /= pico; y[i] /= pico; }
    return { x, y };
  },

  // 2. Altura: el tamaño. Más grande, más grave.
  // Al duplicar el diámetro, el sonido baja una octava.
  F_REF: 256,   // Hz
  D_REF: 64,    // mm: un objeto de 64 mm suena a 256 Hz
  altura(diametro_mm) {
    const f = this.F_REF * this.D_REF / Math.max(diametro_mm, 5);
    return Math.min(2000, Math.max(40, f));
  },

  // 3. Volumen: la luminosidad. Más claro, más fuerte; lo negro casi no suena.
  volumen(luz) {
    return 0.1 + 0.9 * luz;
  },

  // 4. Armonía: el color. La rueda de colores se recorre como el círculo de quintas
  // (la idea de Scriabin): cada 30° de tono se avanza una quinta.
  // El objeto suma una segunda voz, con su misma onda, a ese intervalo; la saturación decide cuánto se oye.
  // Lo gris no agrega nada. Rojo suma la octava; naranjo, la quinta; amarillo, la segunda;
  // verde, la tercera; cian, el tritono; azul, la sexta menor; violeta, la tercera menor.
  INTERVALOS: ['8ª', '2ªm', '2ª', '3ªm', '3ª', '4ª', 'tritono', '5ª', '6ªm', '6ª', '7ªm', '7ª'],
  color(tono, saturacion) {
    if (tono == null) return { razon: 1, mezcla: 0, intervalo: null };
    const paso = Math.round(tono / 30) % 12;        // posición en la rueda, de a 30°
    const semitonos = (paso * 7) % 12 || 12;        // círculo de quintas; el rojo da la octava
    return {
      razon: 2 ** (semitonos / 12),
      semitonos,
      mezcla: Math.min(1, saturacion * 1.5),
      intervalo: this.INTERVALOS[semitonos % 12],
    };
  },

  // ── Modo caja de música ──
  // Cada objeto toca UNA nota cuando su centro cruza la línea de lectura, como un pin de caja de música.
  // El ángulo del objeto en el disco es el ritmo; las rpm, el tempo. La forma sigue siendo el timbre.

  NOTAS: ['do', 'do♯', 're', 're♯', 'mi', 'fa', 'fa♯', 'sol', 'sol♯', 'la', 'la♯', 'si'],
  ESCALAS: {
    'pentatónica':       [0, 2, 4, 7, 9],
    'pentatónica menor': [0, 3, 5, 7, 10],
    'mayor':             [0, 2, 4, 5, 7, 9, 11],
    'menor':             [0, 2, 3, 5, 7, 8, 10],
    'dórica':            [0, 2, 3, 5, 7, 9, 10],
    'hirajoshi':         [0, 2, 3, 7, 8],
    'cromática':         [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  },

  // 5. Nota: la altura que da el tamaño (regla 2), llevada a la nota más cercana de la escala.
  aEscala(midi, escala, tonica) {
    const grados = this.ESCALAS[escala];
    let mejor = Math.round(midi), dm = Infinity;
    for (let k = Math.floor(midi) - 12; k <= Math.ceil(midi) + 12; k++) {
      if (!grados.includes(((k - tonica) % 12 + 12) % 12)) continue;
      const d = Math.abs(k - midi);
      if (d < dm) { dm = d; mejor = k; }
    }
    return mejor;
  },

  // 6. Octava: la pista del disco. Cerca del centro, una octava más grave; en el borde, una más aguda.
  PISTAS: [100, 200],   // mm desde el centro: límites entre la pista interior, la media y la exterior
  pista(radio_mm) {
    return radio_mm < this.PISTAS[0] ? -1 : radio_mm < this.PISTAS[1] ? 0 : 1;
  },

  // 7. Acorde: el color suma su intervalo (regla 4), también llevado a la escala.
  // 8. Intensidad: la luz (regla 3).
  // 9. Resonancia: más grande, suena más largo (segundos que tarda en apagarse a un tercio).
  nota(m, escala, tonica) {
    const libre = 69 + 12 * Math.log2(this.altura(m.diametro) / 440);
    const pista = this.pista(m.radio);
    const midi = this.aEscala(libre, escala, tonica) + 12 * pista;
    const color = this.color(m.tono, m.sat);
    let segunda = null;
    if (color.intervalo) {
      segunda = this.aEscala(midi + color.semitonos, escala, tonica);
      if (segunda <= midi) {   // nunca el unísono: la siguiente nota de la escala hacia arriba
        const grados = this.ESCALAS[escala];
        segunda = midi + 1;
        while (!grados.includes(((segunda - tonica) % 12 + 12) % 12)) segunda++;
      }
    }
    return {
      midi,
      pista,
      frecuencia: 440 * 2 ** ((midi - 69) / 12),
      segunda,
      razon: segunda == null ? 1 : 2 ** ((segunda - midi) / 12),
      mezcla: segunda == null ? 0 : color.mezcla,
      intensidad: this.volumen(m.luz),
      resonancia: 0.25 + m.diametro / 80,
    };
  },

  nombre(midi) {
    return this.NOTAS[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
  },
};
