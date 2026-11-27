// Presets de fábrica: disposiciones de objetos ya puestas en el disco.
// En modo caja de música cada objeto es una nota: su tamaño (tam, en mm) la afina, como el largo de un pin.
//   r:   distancia al centro en mm (pista interior < 100, media < 200, exterior)
//   th:  ángulo en grados en la pantalla al cargar (−90 es la línea de lectura, arriba; se toca en orden decreciente)
//   rot: giro del objeto en grados
// Las alturas se compusieron midiendo cada objeto como lo ve la cámara; si cambias un tamaño, cambia la nota.

const Presets = [
  {
    // Didáctico: ocho dominós, cada uno más chico, suben la escala. Más chico, más agudo.
    nombre: "Escala de dominós", modo: 'caja', rpm: 6, escala: "pentatónica", tonica: 0,
    objetos: [
      { src: 'assets/domino.png', r: 150, th: -100, rot: -100.8, tam: 82.5 },
      { src: 'assets/domino.png', r: 150, th: -145, rot: -145.8, tam: 72.8 },
      { src: 'assets/domino.png', r: 150, th: -190, rot: -190.8, tam: 64.6 },
      { src: 'assets/domino.png', r: 150, th: -235, rot: -235.8, tam: 57.2 },
      { src: 'assets/domino.png', r: 150, th: -280, rot: -280.8, tam: 48.8 },
      { src: 'assets/domino.png', r: 150, th: -325, rot: -325.8, tam: 43.4 },
      { src: 'assets/domino.png', r: 150, th: -370, rot: -370.8, tam: 36.4 },
      { src: 'assets/domino.png', r: 150, th: -415, rot: -415.8, tam: 31.4 },
    ],
  },
  {
    // Fósforos de distintos largos; los quemados (oscuros) suenan más suave.
    nombre: "Fósforos", modo: 'caja', rpm: 8, escala: "pentatónica menor", tonica: 9,
    objetos: [
      { src: 'assets/fosforo.png', r: 150, th: -100, rot: -187.7, tam: 71.5 },
      { src: 'assets/fosforo.png', r: 150, th: -145, rot: -232.7, tam: 63.5 },
      { src: 'assets/fosforo.png', r: 150, th: -167.5, rot: -255.2, tam: 71.5 },
      { src: 'assets/fosforo-quemado.png', r: 150, th: -190, rot: -270.6, tam: 100.7 },
      { src: 'assets/fosforo.png', r: 150, th: -235, rot: -322.7, tam: 86.3 },
      { src: 'assets/fosforo.png', r: 150, th: -257.5, rot: -345.2, tam: 71.5 },
      { src: 'assets/fosforo.png', r: 150, th: -280, rot: -367.7, tam: 63.5 },
      { src: 'assets/fosforo.png', r: 150, th: -302.5, rot: -390.2, tam: 53 },
      { src: 'assets/fosforo.png', r: 150, th: -325, rot: -412.7, tam: 63.5 },
      { src: 'assets/fosforo.png', r: 150, th: -370, rot: -457.7, tam: 71.5 },
      { src: 'assets/fosforo.png', r: 150, th: -392.5, rot: -480.2, tam: 86.3 },
      { src: 'assets/fosforo-quemado.png', r: 150, th: -415, rot: -495.6, tam: 100.7 },
    ],
  },
  {
    // Lento. Bajos de piedras en la pista media y melodía de dominós en la exterior: cuando cruzan juntos, acorde.
    nombre: "Piedras", modo: 'caja', rpm: 3, escala: "pentatónica menor", tonica: 2,
    objetos: [
      { src: 'assets/piedra.png', r: 135, th: -100, rot: -93.7, tam: 139.3 },
      { src: 'assets/domino.png', r: 250, th: -100, rot: -10.8, tam: 72.4 },
      { src: 'assets/domino.png', r: 250, th: -145, rot: -55.8, tam: 63.5 },
      { src: 'assets/piedra.png', r: 140, th: -190, rot: -183.7, tam: 119.9 },
      { src: 'assets/domino.png', r: 250, th: -190, rot: -100.8, tam: 57.5 },
      { src: 'assets/domino.png', r: 250, th: -235, rot: -145.8, tam: 82.3 },
      { src: 'assets/piedra.png', r: 140, th: -280, rot: -273.7, tam: 91.5 },
      { src: 'assets/domino.png', r: 250, th: -280, rot: -190.8, tam: 72.4 },
      { src: 'assets/domino.png', r: 250, th: -325, rot: -235.8, tam: 96.1 },
      { src: 'assets/piedra.png', r: 140, th: -370, rot: -363.7, tam: 104.8 },
      { src: 'assets/domino.png', r: 250, th: -370, rot: -280.8, tam: 82.3 },
      { src: 'assets/domino.png', r: 250, th: -415, rot: -325.8, tam: 72.4 },
    ],
  },
  {
    // Todos los objetos de la mesa a 16 pasos por vuelta. El reloj, casi negro, apenas se oye.
    nombre: "Mesa de trabajo", modo: 'caja', rpm: 6, escala: "pentatónica", tonica: 0,
    objetos: [
      { src: 'assets/reloj.png', r: 150, th: -100, rot: -161.8, tam: 240.4 },
      { src: 'assets/lapiz-01.png', r: 150, th: -145, rot: -234.7, tam: 216.1 },
      { src: 'assets/cortacarton.png', r: 150, th: -190, rot: -277.4, tam: 195.7 },
      { src: 'assets/domino.png', r: 150, th: -235, rot: -235.8, tam: 43.4 },
      { src: 'assets/fosforo.png', r: 150, th: -257.5, rot: -345.2, tam: 71.5 },
      { src: 'assets/piedra.png', r: 150, th: -280, rot: -273.7, tam: 106.5 },
      { src: 'assets/lapiz-01.png', r: 150, th: -325, rot: -414.7, tam: 246.7 },
      { src: 'assets/domino.png', r: 150, th: -370, rot: -370.8, tam: 36.4 },
      { src: 'assets/fosforo-quemado.png', r: 150, th: -392.5, rot: -473.1, tam: 86.8 },
      { src: 'assets/domino.png', r: 150, th: -415, rot: -415.8, tam: 64.6 },
      { src: 'assets/fosforo.png', r: 150, th: -437.5, rot: -525.2, tam: 71.5 },
    ],
  },
];

// ── Más cajas de música ──
Presets.push(
  {
    // Las pistas como octavas: ocho dominós en la pista exterior repican como campanas (una octava arriba)
    // y cuatro piedras en la interior dan el bajo (una octava abajo).
    nombre: "Campanario", modo: 'caja', rpm: 4, escala: "pentatónica", tonica: 0,
    objetos: [
      { src: 'assets/domino.png', r: 230, th: -100, rot: -100, tam: 41.4 },
      { src: 'assets/piedra.png', r: 85, th: -122, rot: 20, tam: 79.3 },
      { src: 'assets/domino.png', r: 230, th: -145, rot: -145, tam: 49.3 },
      { src: 'assets/domino.png', r: 230, th: -190, rot: -190, tam: 55.3 },
      { src: 'assets/piedra.png', r: 85, th: -212, rot: 110, tam: 105.8 },
      { src: 'assets/domino.png', r: 230, th: -235, rot: -235, tam: 65.7 },
      { src: 'assets/domino.png', r: 230, th: -280, rot: -280, tam: 73.8 },
      { src: 'assets/piedra.png', r: 85, th: -302, rot: 200, tam: 94.3 },
      { src: 'assets/domino.png', r: 230, th: -325, rot: -325, tam: 65.7 },
      { src: 'assets/domino.png', r: 230, th: -370, rot: -370, tam: 55.3 },
      { src: 'assets/piedra.png', r: 85, th: -392, rot: 290, tam: 105.8 },
      { src: 'assets/domino.png', r: 230, th: -415, rot: -415, tam: 49.3 },
    ],
  },
  {
    // Un canon: la misma frase de seis dominós dos veces, en la pista media y luego en la exterior
    // (una octava arriba), media vuelta después. La melodía se contesta a sí misma.
    nombre: "Canon", modo: 'caja', rpm: 6, escala: "pentatónica menor", tonica: 9,
    objetos: [
      { src: 'assets/domino.png', r: 150, th: -100, rot: 15, tam: 65.7 },
      { src: 'assets/domino.png', r: 150, th: -130, rot: 70, tam: 49.3 },
      { src: 'assets/domino.png', r: 150, th: -160, rot: 125, tam: 41.4 },
      { src: 'assets/domino.png', r: 150, th: -190, rot: 180, tam: 36.9 },
      { src: 'assets/domino.png', r: 150, th: -220, rot: 235, tam: 41.4 },
      { src: 'assets/domino.png', r: 150, th: -250, rot: 290, tam: 49.3 },
      { src: 'assets/domino.png', r: 230, th: -280, rot: 15, tam: 65.7 },
      { src: 'assets/domino.png', r: 230, th: -310, rot: 70, tam: 49.3 },
      { src: 'assets/domino.png', r: 230, th: -340, rot: 125, tam: 41.4 },
      { src: 'assets/domino.png', r: 230, th: -370, rot: 180, tam: 36.9 },
      { src: 'assets/domino.png', r: 230, th: -400, rot: 235, tam: 41.4 },
      { src: 'assets/domino.png', r: 230, th: -430, rot: 290, tam: 49.3 },
    ],
  },
);

// ── Presets figurativos: cada objeto suena a sí mismo y canta en la escala ──
// La cámara reconoce cada objeto por su huella; el tamaño sigue siendo la nota. «afinacion» va de 0
// (el objeto tal cual: escucha causal) a 1 (el objeto vuelto instrumento).
Presets.push(
  {
    // Un litófono: diez piedras cantan una frase que sube y baja (más chica, más aguda);
    // dos relojes en la pista exterior marcan el pulso cuando pasan bajo la cámara.
    nombre: "Cantera", modo: 'figurativo', afinacion: 0.7, rpm: 6, escala: "pentatónica", tonica: 0,
    objetos: [
      { src: 'assets/piedra.png', r: 150, th: -100, rot: 10, tam: 105.8 },
      { src: 'assets/piedra.png', r: 150, th: -136, rot: 75, tam: 79.3 },
      { src: 'assets/piedra.png', r: 150, th: -172, rot: 140, tam: 70.6 },
      { src: 'assets/piedra.png', r: 150, th: -208, rot: 200, tam: 62.9 },
      { src: 'assets/piedra.png', r: 150, th: -244, rot: 260, tam: 52.9 },
      { src: 'assets/piedra.png', r: 150, th: -280, rot: 320, tam: 62.9 },
      { src: 'assets/piedra.png', r: 150, th: -316, rot: 30, tam: 70.6 },
      { src: 'assets/piedra.png', r: 150, th: -352, rot: 95, tam: 79.3 },
      { src: 'assets/piedra.png', r: 150, th: -388, rot: 160, tam: 94.3 },
      { src: 'assets/piedra.png', r: 150, th: -424, rot: 230, tam: 79.3 },
      { src: 'assets/reloj.png', r: 255, th: -60, rot: 0, tam: 230 },
      { src: 'assets/reloj.png', r: 255, th: -240, rot: 180, tam: 230 },
    ],
  },
  {
    // Un taller lento: el cortacartón corta mientras cruza, el lápiz escribe su propio contorno,
    // los cortahilachas arpegian, los dominós dan notas sueltas y un reloj marca el pulso.
    // Los objetos largos ocupan hasta 80° del disco: están espaciados para que la cámara no los vea pegados.
    nombre: "Taller", modo: 'figurativo', afinacion: 0.55, rpm: 3, escala: "pentatónica menor", tonica: 9,
    objetos: [
      { src: 'assets/cortacarton.png', r: 150, th: -135, rot: -135, tam: 210 },
      { src: 'assets/domino.png', r: 150, th: -190, rot: -60, tam: 49.3 },
      { src: 'assets/cortahilachas.png', r: 135, th: -218, rot: -218, tam: 100 },
      { src: 'assets/domino.png', r: 150, th: -252, rot: 20, tam: 41.4 },
      { src: 'assets/lapiz-01.png', r: 160, th: -300, rot: -300, tam: 220 },
      { src: 'assets/domino.png', r: 150, th: -356, rot: 80, tam: 65.7 },
      { src: 'assets/cortahilachas.png', r: 175, th: -387, rot: -387, tam: 90 },
      { src: 'assets/domino.png', r: 150, th: -420, rot: 150, tam: 36.9 },
      { src: 'assets/reloj.png', r: 255, th: -20, rot: 0, tam: 230 },
    ],
  },
  {
    // Fuego y mar: dos conchas dan el mar afinado; los fósforos raspan, estallan y su llama canta
    // una octava abajo (pista interior); los fósforos quemados crujen entre medio.
    nombre: "Fuego y mar", modo: 'figurativo', afinacion: 0.75, rpm: 2, escala: "pentatónica", tonica: 0,
    objetos: [
      { src: 'assets/concha.png', r: 175, th: -100, rot: 0, tam: 149 },
      { src: 'assets/fosforo.png', r: 90, th: -140, rot: -140, tam: 75 },
      { src: 'assets/fosforo-quemado.png', r: 150, th: -165, rot: 30, tam: 75 },
      { src: 'assets/fosforo.png', r: 85, th: -200, rot: -200, tam: 62 },
      { src: 'assets/fosforo-quemado.png', r: 160, th: -225, rot: 120, tam: 60 },
      { src: 'assets/concha.png', r: 175, th: -280, rot: 180, tam: 120 },
      { src: 'assets/fosforo.png', r: 90, th: -320, rot: -320, tam: 85 },
      { src: 'assets/fosforo-quemado.png', r: 150, th: -350, rot: 250, tam: 70 },
      { src: 'assets/fosforo.png', r: 85, th: -380, rot: -380, tam: 68 },
    ],
  },
  {
    // Una relojería: tres relojes de tamaños distintos, cada uno con su tic en otra altura, se turnan el pulso;
    // dos cortahilachas arpegian por dentro y tres dominós dan notas sueltas.
    nombre: "Relojería", modo: 'figurativo', afinacion: 0.65, rpm: 4, escala: "pentatónica", tonica: 0,
    objetos: [
      { src: 'assets/reloj.png', r: 255, th: -100, rot: -100, tam: 230 },
      { src: 'assets/cortahilachas.png', r: 130, th: -130, rot: -130, tam: 100 },
      { src: 'assets/domino.png', r: 180, th: -165, rot: 40, tam: 49.3 },
      { src: 'assets/reloj.png', r: 255, th: -220, rot: -220, tam: 190 },
      { src: 'assets/cortahilachas.png', r: 150, th: -255, rot: -255, tam: 85 },
      { src: 'assets/domino.png', r: 180, th: -285, rot: 150, tam: 41.4 },
      { src: 'assets/reloj.png', r: 255, th: -340, rot: -340, tam: 160 },
      { src: 'assets/domino.png', r: 180, th: -400, rot: 260, tam: 65.7 },
    ],
  },
  {
    // Una playa: dos conchas dan el mar afinado; seis piedras golpean graves, como cantos rodados
    // (una frase lenta en la pentatónica menor de la), y dos fósforos quemados quedan de una fogata.
    nombre: "Playa", modo: 'figurativo', afinacion: 0.7, rpm: 2, escala: "pentatónica menor", tonica: 9,
    objetos: [
      { src: 'assets/concha.png', r: 180, th: -100, rot: 0, tam: 149 },
      { src: 'assets/piedra.png', r: 130, th: -145, rot: 30, tam: 94.3 },
      { src: 'assets/fosforo-quemado.png', r: 240, th: -165, rot: 60, tam: 75 },
      { src: 'assets/piedra.png', r: 130, th: -185, rot: 100, tam: 79.3 },
      { src: 'assets/piedra.png', r: 130, th: -225, rot: 170, tam: 62.9 },
      { src: 'assets/concha.png', r: 180, th: -280, rot: 180, tam: 120 },
      { src: 'assets/piedra.png', r: 130, th: -325, rot: 240, tam: 70.6 },
      { src: 'assets/fosforo-quemado.png', r: 240, th: -345, rot: 200, tam: 65 },
      { src: 'assets/piedra.png', r: 130, th: -365, rot: 310, tam: 79.3 },
      { src: 'assets/piedra.png', r: 130, th: -405, rot: 20, tam: 105.8 },
    ],
  },
);

// Sinfonías: varios discos a la vez. Cada disco es un preset de arriba (por su nombre), con cambios opcionales.
// Todos parten juntos; las rpm distintas cruzan los ritmos.
const Sinfonias = [
  {
    // La pentatónica de do y la pentatónica menor de la comparten las mismas cinco notas: nada choca.
    // 6 : 4 : 2 rpm — los fósforos dan tres vueltas mientras la mesa da una.
    nombre: "Pentatónica a tres",
    discos: [
      { preset: "Fósforos", rpm: 6 },
      { preset: "Escala de dominós", rpm: 4 },
      { preset: "Mesa de trabajo", rpm: 2 },
    ],
  },
  {
    // Los tres presets figurativos juntos: la cantera canta la melodía, el taller la acompaña
    // y el fuego y el mar dan el fondo. Las mismas cinco notas en los tres.
    nombre: "Objetos sonoros",
    discos: [
      { preset: "Cantera", rpm: 6 },
      { preset: "Taller", rpm: 3 },
      { preset: "Fuego y mar", rpm: 2 },
    ],
  },
  // En estas, algunas cajas de música pasan al modo figurativo: la cámara lee las mismas notas, así que
  // la melodía queda intacta y cambia el instrumento (los dominós se vuelven marimba; las piedras, litófono).
  {
    // Todo lo que tiene mecanismo: los relojes marcan el pulso, el taller corta y escribe a la mitad
    // de velocidad, y el campanario repica en marimba de dominós con el bajo en litófono. 4 : 2 : 4 rpm.
    nombre: "Mecanismo",
    discos: [
      { preset: "Relojería", rpm: 4 },
      { preset: "Taller", rpm: 2 },
      { preset: "Campanario", modo: 'figurativo', afinacion: 0.8, rpm: 4 },
    ],
  },
  {
    // La orilla: el mar de las conchas, las piedras de la playa, una fogata que se enciende muy lento
    // y el canon de dominós como un eco que llega del agua. 2 : 1 : 6 rpm.
    nombre: "Orilla",
    discos: [
      { preset: "Playa", rpm: 2 },
      { preset: "Fuego y mar", rpm: 1 },
      { preset: "Canon", modo: 'figurativo', afinacion: 0.85, rpm: 6 },
    ],
  },
  {
    // Solo golpes: la frase de la cantera, los cantos rodados de la playa al doble de su velocidad
    // y la escala de dominós en marimba. Una sinfonía de percusión afinada. 6 : 3 : 4 rpm.
    nombre: "Cantos rodados",
    discos: [
      { preset: "Cantera", rpm: 6 },
      { preset: "Playa", rpm: 3 },
      { preset: "Escala de dominós", modo: 'figurativo', afinacion: 0.9, rpm: 4 },
    ],
  },
];
