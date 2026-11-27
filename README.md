# Partitura

Una obra sonora interactiva: objetos cotidianos —una piedra, un fósforo, un reloj, un dominó— se ponen sobre un disco que gira; una cámara los lee al pasar y los convierte en sonido. Cada objeto puede sonar como el contorno de su silueta, como una nota de caja de música o como sí mismo: la piedra golpea, el fósforo se enciende, el lápiz escribe. Y mientras suena a sí mismo, canta en una escala.

Todo corre en el navegador, sin dependencias: la cámara es una simulación del disco, el análisis de imagen y la síntesis de sonido están escritos a mano en JavaScript.

**En línea:** [partitura.mateoarce.cl](https://partitura.mateoarce.cl) · los sonidos figurativos, con sus fichas y espectrogramas: [partitura.mateoarce.cl/sonidos](https://partitura.mateoarce.cl/sonidos/)

![El preset «Taller» en modo figurativo: cortacartón, dominós, cortahilachas, lápiz y reloj giran sobre el disco; a la derecha, lo que ve la cámara y sus perillas](docs/capturas/figurativo.jpg)

```
python3 servidor.py          # abre http://localhost:8000
```

---

## Índice

1. [El concepto](#el-concepto)
2. [Cómo funciona](#cómo-funciona)
3. [Los tres modos](#los-tres-modos)
4. [El modo figurativo](#el-modo-figurativo)
5. [Síntesis de sonido](#síntesis-de-sonido)
6. [Uso](#uso)
7. [Presets](#presets)
8. [Objetos propios](#objetos-propios)
9. [El laboratorio de sonidos (Python)](#el-laboratorio-de-sonidos-python)
10. [Estructura del proyecto](#estructura-del-proyecto)
11. [Límites conocidos](#límites-conocidos)
12. [Referencias](#referencias)

---

## El concepto

Partitura trabaja en el terreno que abrió **Pierre Schaeffer**. Schaeffer descubrió el *objeto sonoro* con un disco que giraba: el *sillon fermé*, un surco cerrado que repetía un fragmento hasta que se dejaba de oír la causa («una campana») y quedaba el sonido. En su *Tratado de los objetos musicales* (1966) propuso describir cualquier sonido por su forma y no por su origen, con siete criterios: **masa, dinámica, timbre armónico, perfil melódico, perfil de masa, grano y allure**. Esos criterios son, en esta obra, los parámetros de la síntesis.

**Michel Chion**, en *La audiovisión* (1990), explica qué pasa cuando se ve y se oye a la vez: la **síncresis** suelda lo que aparece con lo que suena aunque no tengan relación real. La línea de lectura del disco es una máquina de síncresis: un objeto la cruza, destella y suena; por eso un oscilador ya se oye como «la piedra». Chion distingue tres escuchas, y los tres modos de Partitura recorren las tres:

| Modo | Escucha | Qué se oye |
|---|---|---|
| **Dron** | reducida | la forma del objeto vuelta timbre; la causa desaparece |
| **Caja de música** | semántica | un código: escalas y notas |
| **Figurativo** | causal | el objeto mismo, su *rendu*: no una grabación, sino la sensación compuesta de su sonido |

En el modo figurativo, la perilla **afinación** recorre el camino entre la escucha causal y la musical: en 0 el objeto suena tal cual; en 1 se vuelve instrumento —la piedra, un litófono; el dominó, una marimba—.

Otros conceptos de Chion que la obra pone en juego: el **valor añadido** (aquí invertido: la imagen del objeto le da materia a un sonido abstracto), la **anempatía** (el disco gira indiferente, como una caja de música), la **vectorización del tiempo** (los golpes que se apagan empujan cada vuelta) y la **magnetización espacial** (cada voz se oye a la izquierda o a la derecha según dónde está el objeto en el cuadro).

La investigación completa, con las fichas de cada objeto según los criterios de Schaeffer y las rondas de ajuste de cada sonido, está en el documento *Partitura — investigación sonora*.

---

## Cómo funciona

```
 objetos en el disco ──► cámara (una mancha por objeto) ──► medidas ──► reglas ──► voces de sonido
        ▲                        │
        └── el disco gira ───────┘
```

### El disco y la cámara

El disco mide 600 mm de diámetro y gira a una de nueve velocidades (de 0,5 a 16 rpm). La cámara mira un rectángulo fijo de 220 × 280 mm en la parte de arriba del disco, a **1,5 mm por píxel**: un cuadro de 147 × 187 píxeles. En la caja de música y en el modo figurativo, una **línea de lectura** vertical atraviesa el centro de ese cuadro.

Cada cuadro, por cada disco:

1. **Revelado.** La imagen pasa por los ajustes de la cámara, como lo harían el sensor y el procesador: desenfoque, temperatura, saturación y matiz (una matriz de color), brillo, contraste y ruido. El disco vacío se revela con los mismos ajustes y sirve de referencia.
2. **Resta de fondo.** Lo que difiere del disco vacío más que el **umbral** es objeto.
3. **Manchas.** Los píxeles conectados forman manchas; las de menos de 30 píxeles se descartan.
4. **Medidas** de cada mancha: su centro, su área (y de ella un diámetro equivalente), su luz, su tono y su saturación, su contorno (la distancia desde el centro hasta el borde en 256 direcciones) y su **huella** (cuán alargada es, cuánto llena su elipse, su textura).
5. **Seguimiento.** Cada mancha se reconoce en el cuadro siguiente por cercanía de su centro, y conserva su identidad.
6. **Lectura estable.** El tamaño que decide la nota es la mediana de los últimos quince cuadros en que el objeto se vio entero: un fósforo de 7 píxeles de ancho no cambia de nota por un píxel de más.

### Las reglas

Las reglas de traducción están en [`reglas.js`](reglas.js), escritas para leerse:

| # | Regla | Qué traduce |
|---|---|---|
| 1 | **Timbre** | el contorno se recorre cientos de veces por segundo (x a la izquierda, y a la derecha): un círculo da un tono puro, las puntas agregan armónicos. En un osciloscopio X-Y, el sonido redibuja la silueta |
| 2 | **Altura** | más grande, más grave: f = 256 · 64 / diámetro (un objeto de 64 mm suena a 256 Hz) |
| 3 | **Volumen** | más claro, más fuerte: 0,1 + 0,9 · luz |
| 4 | **Armonía** | el color recorre el círculo de quintas (cada 30° de tono, una quinta) y suma una segunda voz; la saturación decide cuánto se oye |
| 5 | **Nota** | la altura de la regla 2, llevada a la nota más cercana de la escala elegida |
| 6 | **Octava** | la pista del disco: interior (< 100 mm del centro) una octava abajo, exterior (≥ 200 mm) una arriba |
| 7 | **Acorde** | el intervalo del color, también llevado a la escala |
| 8 | **Intensidad** | la luz |
| 9 | **Resonancia** | más grande, suena más largo: 0,25 + diámetro / 80 segundos |

Escalas: pentatónica, pentatónica menor, mayor, menor, dórica, hirajoshi y cromática, sobre cualquier tónica.

---

## Los tres modos

**Dron.** Cada objeto suena continuo mientras la cámara lo ve. Su timbre es su contorno (regla 1); su altura, su tamaño; su segunda voz, su color. El osciloscopio muestra la silueta reconstruida por el sonido.

**Caja de música.** Cada objeto toca **una nota** cuando su centro cruza la línea de lectura, como un pin de caja de música: el ángulo del objeto en el disco es el ritmo, las rpm son el tempo. Ataque de 4 ms y caída exponencial; hasta 32 notas a la vez. Un objeto que la cámara ve partido no repite su nota: no suena otra a la misma altura de la línea dentro de 250 ms.

**Figurativo.** Cada objeto suena a sí mismo y canta en la escala. Se explica en la sección siguiente.

---

## El modo figurativo

### Excitador y resonador

Cada voz figurativa sigue el modelo de los instrumentos de modelado físico: el **gesto** del objeto (un golpe, un raspado, un corte, una puntada) excita dos bancos de resonancias:

- uno **figurativo**: su material (la piedra, el plástico, el acero, la cavidad de la concha);
- uno **afinado**: las notas que la cámara le da por su tamaño y su color.

La perilla **afinación** reparte el gesto entre los dos.

### Cada objeto, un rol según su tipo

El disco es una pequeña orquesta ordenada por la tipología de Schaeffer. El giro es la mano: las rpm deciden la velocidad de los gestos.

| Tipo | Objeto | Rol | Cómo toca |
|---|---|---|---|
| Impulsivo | piedra | litófono | un golpe pesado y sin nota que, afinado, canta su nota, al cruzar la línea |
| Impulsivo | dominó | marimba de plástico | un clac seco que, afinado, suena con los parciales de una marimba |
| Impulsivo | fósforo quemado | percusión fantasma | un crujido de carbón y su ceniza, apenas teñido por la nota |
| Iterativo | reloj | el pulso | mientras se ve, su tic-tac (tres clics por latido: desbloqueo, impulso, caída) divide la vuelta del disco en partes iguales; afinado, suena como unas claves |
| Iterativo | cortahilachas | arpegio | en cada puntada el hilo se tensa y se corta como una cuerda pulsada; afinado, cada hilo es una nota del acorde |
| Sostenido | fósforo | gesto en tres tiempos | raspa al acercarse a la línea, estalla al cruzarla y su llama queda encendida mientras se ve; afinada, la llama canta la nota y su quinta |
| Sostenido | cortacartón | el corte que canta | el corte dura lo que el objeto tarda en cruzar el cuadro; la hoja cruza las ondas del cartón (el «krrrr») |
| Sostenido | lápiz | escribe su contorno | recorre la silueta que lee la cámara: donde el borde se aleja del centro el trazo va rápido, donde se acerca se levanta |
| Sostenido | concha | el mar afinado | el ruido del cuarto pasa por la cavidad; afinada, la cavidad resuena en el acorde; las olas duran una fracción de la vuelta |

### Reconocimiento por huella

La obra no sabe qué objeto es: lo reconoce la cámara. Al cargar, cada objeto de la bandeja se pone solo frente a la cámara y se mide su **huella**: cuán alargado es, cuánto llena su elipse, su luz, su saturación y su textura. El tamaño no cuenta, porque el tamaño es la nota. Cada mancha toma la voz de la huella más parecida, así que un objeto nuevo suena como el que más se le parece, sin configurar nada.

En discos de prueba con seis copias de cada objeto, de tamaños y giros distintos, la cámara reconoce **ocho de los nueve objetos sin errores** y la concha en cerca del 80 %. Llegar ahí pidió estas reglas:

- **Votar con el objeto entero.** La cámara vota cuadro a cuadro y decide por mayoría de los últimos quince; solo votan los cuadros en que el objeto se ve entero (a medio entrar, una tajada de piedra parece un fósforo). Un objeto cortado por el borde solo vota si está centrado en el cuadro: es más grande que el cuadro, como el lápiz.
- **Sin parecido, sin voz.** Una mancha que no se parece a ningún objeto (los objetos reales quedan cerca de su huella; los pedacitos sueltos, lejos) no vota y no suena.
- **Pedacitos sueltos.** Un pedazo pequeño dentro de la silueta de una mancha mayor es parte de ella (la concha, que la cámara ve partida).
- **Anclas.** Las voces que viven mientras se ve el objeto se atan a un ancla que sigue al objeto, no a la mancha, que puede partirse y recomponerse.
- **Certeza antes de sonar.** Una voz empieza cuando la cámara ya vio el objeto entero tres veces (o centrado y cortado veinte veces, si nunca cabe).
- **Memoria limpia.** Al cargar un preset, la cámara olvida lo que vio.

El disco muestra junto a cada objeto lo que la cámara cree que es, y la columna de datos muestra su huella y su distancia a la más parecida.

---

## Síntesis de sonido

### El motor del navegador

El sonido se genera muestra por muestra en dos procesadores de audio (`AudioWorklet`), que comparten un compresor y el osciloscopio:

- **`voces`** (en [`main.js`](main.js)): los drones del modo dron —una tabla de onda hecha del contorno, con una segunda voz para el color— y las notas de la caja de música.
- **`figurativas`** ([`figurativo.js`](figurativo.js)): las nueve voces del modo figurativo.

### Las técnicas

| Técnica | Cómo funciona | Dónde |
|---|---|---|
| **Síntesis modal** | un sólido golpeado suena como una suma de resonancias que se apagan, cada una con su frecuencia, su caída y su amplitud | piedra, dominó, fósforo quemado, la caja del reloj, el banco afinado de todas las voces |
| **Partículas** | muchos micro-impactos con tiempos al azar (procesos de Poisson) cuya densidad sigue un gesto | el raspado y el crepitar del fósforo, la ceniza, el corte, el frote del hilo, la textura del papel |
| **Procedural** | ruido moldeado por envolventes y filtros que cambian en el tiempo | la llama, el estallido, el escape del reloj, el mar, el roce del lápiz |
| **Cuerda pulsada (Karplus-Strong)** | un ruido que recircula por un retardo de un período y se va apagando; un filtro pasa todo afina la fracción de muestra | el hilo del cortahilachas |

### Cómo se construye cada sonido

- **Piedra.** Un golpe de 0,2 a 0,4 ms (más largo mientras más pesada; más corto si es clara, es decir, más dura) y a lo más un rebote. Excita un racimo de ~20 modos inarmónicos muy amortiguados —tantos y tan cortos que se funden en un ruido coloreado, sin nota—, más un golpe sordo de ruido grave que le da peso. Suenan dos piedras: la que pasa y otra contra la que choca.
- **Dominó.** Las proporciones de una barra libre (1 : 2,76 : 5,40), con caídas de menos de 4 ms: un clac, no una campanita. Afinado, las proporciones de una marimba (1 : 4 : 10).
- **Fósforo quemado.** De tres a siete micro-fracturas en un carbón muy amortiguado, y una ceniza de partículas cada vez más escasas.
- **Reloj.** Tres clics por latido sobre los modos de una placa circular, secos (se apagan en ~1 ms), más un leve cuerpo de la caja. El tic y el tac golpean distinto. El pulso se sincroniza con la vuelta del disco.
- **Cortahilachas.** Por puntada: un frote breve que crece (el hilo se tensa), una cuerda pulsada que se apaga en 20 a 40 ms y un tic diminuto de acero. Las puntadas caen en una rejilla del tempo.
- **Fósforo.** Raspado: partículas filtradas entre 1,8 y 9 kHz, cuya densidad sube al acercarse a la línea. Estallido: ataque de 3 ms y un ruido que se abre a 9 kHz y se cierra hacia 1,5 kHz (perfil de masa). Llama: un lamido grave bajo 180 Hz y un siseo tenue, con un temblor lento (la allure). Proporciones: el estallido 5 dB sobre el raspado; la llama, 13 dB bajo el estallido.
- **Cortacartón.** Partículas parejas al ritmo de la mano y un roce continuo; las ondas del cartón (cada 3,5 mm) cambian la densidad de roturas sin golpear, y un suavizador baja cualquier pico que sobresalga más de 6 dB de su entorno.
- **Lápiz.** Un roce continuo, no granos: ruido filtrado cuya intensidad sigue la velocidad del trazo; la textura del papel queda muy por debajo; un tinte grave de la hoja sobre la mesa.
- **Concha.** Ruido rosa por cinco resonancias anchas de la cavidad (sin nota clara); olas como una ondulación lenta de la intensidad.

### Lo que dejaron las rondas de escucha

Los sonidos se diseñaron en Python, se ajustaron con lo que se escuchó, y luego se pasaron al navegador. Algunas lecciones:

- **Un anillo afinado y breve suena a vidrio.** La primera piedra y el primer reloj se parecían: «objetos pequeñitos chocando con un vaso de vidrio». Ambos eran pocas resonancias limpias que sonaban de 10 a 80 ms. Desde entonces, solo el metal y la cerámica anillan, y brevemente; madera, carbón, plástico, piedra e hilo son secos.
- **Un clic con demasiado cuerpo suena «a ladrillo».** El primer cortacartón sacaba la hoja clic a clic; sonaba pesado, y pasó a cortar.
- **Los granos sueltos suenan a crepitar, no a grafito.** El lápiz pasó de partículas a un roce continuo.
- **Los golpes se cuelan.** En el corte del cartón, cada onda golpeaba; ahora solo cambia la densidad.

Las voces del navegador se calibraron sin escucharlas: cada una renderizada en Node y medida (pico, nivel, golpes, anillo), para que suenen parejas entre sí y con el mismo nivel en afinación 0 y 1.

---

## Uso

### Abrirla

En línea: [partitura.mateoarce.cl](https://partitura.mateoarce.cl), publicada con GitHub Pages desde la rama `main` (cada push a `main` la actualiza). En local:

```
python3 servidor.py
```

Abre `http://localhost:8000`. El servidor lista los objetos de la carpeta `assets/` y guarda los objetos nuevos que se suben desde la página. También funciona con cualquier servidor estático (Live Server, GitHub Pages): la bandeja se lee de `assets/lista.json` (que `servidor.py` actualiza al arrancar), pero los objetos nuevos no se pueden guardar en disco. Abierta como archivo suelto (`file://`), el modo figurativo queda en silencio: su motor se carga como módulo.

### Controles

- **Bandeja** (izquierda): arrastra un objeto al disco. **+** sube una foto propia.
- **Sobre el disco:** arrastrar mueve un objeto; soltarlo fuera lo quita; soltarlo en otro disco lo muda. **Rueda:** tamaño. **Shift + rueda:** giro.
- **Abajo:** pausa y velocidad; modo (dron, caja de música, figurativo); escala y tónica; **afinación** (solo en figurativo); presets.
- **Varios discos:** **+ disco** agrega hasta cuatro, cada uno con su velocidad, modo, escala y objetos. Clic en un disco lo elige: los controles, la cámara y los datos son los suyos. **sincronizar** los vuelve a todos al inicio.
- **Cámara** (derecha): lo que ve la cámara, con lo que separa del fondo en rojo; ocho perillas (brillo, contraste, saturación, temperatura, matiz, desenfoque, ruido, umbral), cada una con su ↺ para volver al valor inicial; el osciloscopio X-Y; los datos de cada objeto.
- **Modo músico:** las flechas en los bordes pliegan los paneles; el botón de la esquina (o **M**) pliega todo y deja solo los discos.

### Atajos

| Tecla | Acción |
|---|---|
| Espacio | pausa o gira el disco elegido |
| Shift + Espacio | pausa o gira todos |
| ↑ / ↓ | más rápido / más lento |
| 1 a 4 | elige un disco |
| M | modo músico |

En las perillas: arrastrar ↕ (Shift: fino), rueda, doble clic para reiniciar.

---

## Presets

Los presets son disposiciones de objetos ya puestas en el disco. En la caja de música y en el modo figurativo cada objeto es una nota: su tamaño la afina, como el largo de un pin. Todos están verificados nota por nota y casi todos usan las mismas cinco notas (la pentatónica de do o su relativa, la pentatónica menor de la), así que se pueden combinar sin chocar.

### Caja de música

| Preset | Qué toca |
|---|---|
| Escala de dominós | ocho dominós, cada uno más chico, suben la escala |
| Fósforos | una melodía con fósforos de distintos largos |
| Piedras | lento, con acordes: piedras en el bajo y dominós en la melodía |
| Mesa de trabajo | casi todos los objetos de la mesa |
| Campanario | dominós en la pista exterior repican como campanas; piedras en la interior dan el bajo |
| Canon | la misma frase dos veces, en la pista media y una octava arriba, media vuelta después |

### Figurativo

| Preset | Qué hace |
|---|---|
| Cantera | diez piedras cantan una frase en litófono; dos relojes marcan el pulso |
| Taller | corte, escritura, arpegios, notas de dominó y el pulso de un reloj |
| Fuego y mar | fósforos que se encienden, crujidos y dos conchas con el mar afinado |
| Relojería | tres relojes, cada tic en otra altura; arpegios y notas de dominó |
| Playa | el mar de las conchas, piedras graves como cantos rodados y restos de una fogata |

### Sinfonías (varios discos)

| Sinfonía | Discos (rpm) |
|---|---|
| ♫ Pentatónica a tres | Fósforos (6), Escala de dominós (4), Mesa de trabajo (2) — caja de música |
| ♫ Objetos sonoros | Cantera (6), Taller (3), Fuego y mar (2) |
| ♫ Mecanismo | Relojería (4), Taller (2), Campanario en figurativo (4) |
| ♫ Orilla | Playa (2), Fuego y mar (1), Canon en figurativo (6) |
| ♫ Cantos rodados | Cantera (6), Playa (3), Escala de dominós en figurativo (4) |

![La sinfonía «Pentatónica a tres»: tres discos en caja de música —fósforos, dominós y una mesa de trabajo— girando a 6, 4 y 2 rpm](docs/capturas/sinfonia.jpg)

En las sinfonías, algunas cajas de música pasan al modo figurativo: la cámara lee las mismas notas, así que la melodía queda intacta y cambia el instrumento.

### Presets propios

**guardar** guarda el disco (o, con varios discos, la sinfonía) en este navegador; **exportar** e **importar** lo mueven como archivo `.json`. El formato es el mismo de [`presets.js`](presets.js):

```js
{
  nombre: "Mi preset", modo: 'figurativo', afinacion: 0.6, rpm: 4, escala: "pentatónica", tonica: 0,
  objetos: [
    // r: distancia al centro en mm; th: ángulo en grados en la pantalla (−90 es la línea de lectura);
    // rot: giro del objeto en grados; tam: tamaño del lado mayor en mm (decide la nota)
    { src: 'assets/piedra.png', r: 150, th: -100, rot: 10, tam: 80 },
  ],
}
```

---

## Objetos propios

**+** en la bandeja (o soltar una foto en la ventana) abre el editor de objetos:

- **Recorte automático del fondo.** El fondo se estima en los bordes de la foto como un plano de color (admite un degradé de luz) y se quita lo que se le parece y está conectado con el borde. Las sombras se distinguen de los objetos porque oscurecen el fondo de a poco, mientras que un objeto tiene borde: un píxel más oscuro solo se quita si el salto desde sus vecinos es suave. Lo que queda encerrado dentro del objeto se conserva.
- **Perillas:** recorte, sombras, borde y tamaño. La de sombras parte en un valor elegido para cada foto: si el objeto se achica al quitar sombras fuertes (una piedra gris sobre papel blanco), se lo estaba comiendo, y parte más bajo.
- **Tamaño real**, comparándolo a escala con el dominó y el lápiz.
- **guardar en la bandeja** escribe `assets/<nombre>.png`, su tamaño en `assets/medidas.json` y la foto original en `originales/` (con `servidor.py`).

Un objeto nuevo suena desde el primer momento: en el modo figurativo toma la voz del objeto que más se le parece.

---

## El laboratorio de sonidos (Python)

En [`sonidos/`](sonidos/) están los prototipos con que se diseñaron los sonidos figurativos, antes de pasarlos al navegador. Cada objeto es una función que recibe lo que leería la cámara (tamaño, luz) y devuelve audio, junto a su ficha de Schaeffer.

```
python3 -m venv .venv
.venv/bin/pip install -r sonidos/requirements.txt     # numpy, scipy, pillow
.venv/bin/python sonidos/generar.py
```

`generar.py` escribe en `sonidos/salida/` cada variación como `.wav` y su espectrograma (frecuencia logarítmica de 50 Hz a 20 kHz, con la forma de onda encima), y arma `sonidos/index.html` para escucharlas: con el servidor andando, en `http://localhost:8000/sonidos/`, o en línea en [partitura.mateoarce.cl/sonidos](https://partitura.mateoarce.cl/sonidos/). Desde la obra se llega con el botón **sonidos ↗**.

![La página de escucha: la fila de dominós que cae (forma de onda y espectrograma) y la ficha de Schaeffer del lápiz](docs/capturas/sonidos.jpg)

Los prototipos y el motor del navegador son dos implementaciones de las mismas recetas: el laboratorio sirve para diseñar y escuchar con calma; `figurativo.js` es la versión en tiempo real, conectada a la cámara.

---

## Estructura del proyecto

```
index.html            la página
style.css             los estilos
main.js               cámara, análisis, discos, interacción, drones y caja de música, presets, editor de objetos
reglas.js             las reglas de traducción, escritas para leerse
figurativo.js         el motor del modo figurativo (AudioWorklet)
presets.js            presets de fábrica y sinfonías
servidor.py           servidor local: lista los objetos y guarda los nuevos
assets/               los objetos (PNG recortados), medidas.json (tamaño real) y lista.json
assets/pruebas/       figuras de prueba, ocultas
originales/           las fotos originales de cada objeto
sonidos/objetos.py    prototipos de los sonidos figurativos, con sus fichas de Schaeffer
sonidos/generar.py    genera los .wav, sus espectrogramas y la página de escucha
docs/capturas/        capturas de la obra funcionando, para este README
CNAME                 el dominio de GitHub Pages (partitura.mateoarce.cl)
```

---

## Límites conocidos

- **La concha** tiene zonas grises parecidas al disco, y la cámara la ve partida. Sus pedacitos no suenan por su cuenta, pero de vez en cuando uno pasa por piedra. En la caja de música puede tocar notas de más.
- **Objetos que se tocan** se ven como una sola mancha. Los objetos largos (el cortacartón, el lápiz) ocupan hasta 80° del disco: hay que dejarles espacio.
- **Escalas de siete notas** dejan menos margen que las pentatónicas: un pequeño error de tamaño puede mover una nota.
- **Recorte de fondo:** un objeto blanco sobre fondo blanco no se puede separar; los huecos dentro de un objeto quedan sólidos.
- **Los ajustes de la cámara** cambian la luz y el color que mide; las huellas se recalculan con ellos, pero un ajuste extremo puede confundir el reconocimiento.
- **Fotos HEIC** (iPhone) solo se abren en Safari.

---

## Referencias

- Pierre Schaeffer, *Tratado de los objetos musicales* (1966; Alianza, 1988).
- Michel Chion, *Guía de los objetos sonoros* (1983).
- Michel Chion, *La audiovisión* (1990; Paidós, 1993).
- Andy Farnell, *Designing Sound* (MIT Press, 2010) — recetas procedurales de fuego y relojes.
- Perry Cook, *Real Sound Synthesis for Interactive Applications* (A K Peters, 2002) — síntesis de partículas.
- Kees van den Doel, Paul Kry y Dinesh Pai, *FoleyAutomatic* (SIGGRAPH 2001) — síntesis modal.
- Kevin Karplus y Alex Strong, «Digital Synthesis of Plucked-String and Drum Timbres», *Computer Music Journal* 7(2) (1983).
