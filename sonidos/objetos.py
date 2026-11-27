"""Sonidos figurativos: cada objeto de Partitura como un objeto sonoro (Schaeffer) que se "restituye" (Chion).

No son grabaciones: cada sonido se compone con técnicas de síntesis y depende de lo que la cámara lee
del objeto (tamaño en mm, luz de 0 a 1), así dos piedras distintas suenan a piedra, pero cada una a la suya.

Técnicas:
  - síntesis modal (piedra, caja del reloj): un sólido golpeado suena como una suma de resonancias que se apagan;
  - partículas (raspado y crepitar del fósforo): muchos micro-impactos con tiempos al azar;
  - procedural (llama, escape del reloj, el mar en la concha): ruido modelado por envolventes y filtros que cambian;
  - cuerda pulsada, Karplus-Strong (el hilo del cortahilachas).
Regla aprendida al escuchar: una resonancia afinada que dura más de unos milisegundos suena a vidrio o a metal.
Solo el metal y la cerámica pueden "anillar", y brevemente; madera, carbón, plástico, piedra e hilo son secos.
"""
import numpy as np
from scipy import signal

SR = 48000


# ── Fichas: los siete criterios morfológicos de Schaeffer para cada objeto ──
# Lo que va entre corchetes es lo que la cámara modula.
FICHAS = {
    "piedra": {
        "gesto": "choque de piedra contra piedra",
        "tipo": "impulsivo, masa compleja",
        "masa": "ruido coloreado medio-grave, sin nota: muchas resonancias muy amortiguadas; más grande, más grave [tamaño]",
        "dinámica": "ataque pesado y una caída de 30 a 60 ms; casi no rebota",
        "timbre armónico": "opaco y terroso; una piedra clara es más dura y algo más brillante [luz]",
        "perfil melódico": "ninguno",
        "perfil de masa": "se cierra rápido: queda el golpe grave",
        "grano": "áspero: la superficie rugosa raspa en el contacto",
        "allure": "ninguna",
    },
    "fosforo": {
        "gesto": "raspar y encender",
        "tipo": "sostenido con grano, en tres fases",
        "masa": "compleja: frote agudo, estallido ancho, llama grave",
        "dinámica": "frotado creciente, explosión de 3 ms, llama que se apaga",
        "timbre armónico": "brillante en el raspado, opaco en la llama [luz]",
        "perfil melódico": "ninguno",
        "perfil de masa": "se abre en el estallido y se cierra hacia la llama",
        "grano": "áspero en el raspado (fricción), crepitante en la llama",
        "allure": "irregular: el temblor de la llama; más largo el fósforo, más dura [tamaño]",
    },
    "reloj": {
        "gesto": "el tic-tac del escape",
        "tipo": "iterativo regular, de objetos diminutos",
        "masa": "clics agudos (5 a 12 kHz), sin nota; caja más chica, más aguda [tamaño]",
        "dinámica": "tres clics secos por latido (desbloqueo, impulso, caída), de 2 a 4 ms cada uno",
        "timbre armónico": "seco, sin anillo [luz]",
        "perfil melódico": "ninguno",
        "perfil de masa": "estable",
        "grano": "ninguno",
        "allure": "muy regular: 5 latidos por segundo; el tic y el tac no son iguales",
    },
    "fosforo-quemado": {
        "gesto": "el palito carbonizado que se quiebra",
        "tipo": "impulsivo débil, con grano",
        "masa": "compleja, sin nota: carbón muy amortiguado [tamaño]",
        "dinámica": "un crujido de 3 a 7 micro-fracturas en 30 ms, luego casi nada",
        "timbre armónico": "seco y opaco; más oscuro, más sordo [luz]",
        "perfil melódico": "ninguno",
        "perfil de masa": "se cierra: del crujido a la ceniza",
        "grano": "la ceniza que se desmorona: partículas diminutas cada vez más escasas",
        "allure": "ninguna",
    },
    "cortacarton": {
        "gesto": "cortar con la hoja: papel o cartón corrugado",
        "tipo": "sostenido con grano, un trazo",
        "masa": "ruido coloreado: agudo y fino en el papel, medio y áspero en el cartón [tamaño]",
        "dinámica": "el corte entra, crece y se frena con la mano; el papel se suelta con un susurro",
        "timbre armónico": "seco; más luz, más brillo [luz]",
        "perfil melódico": "ninguno",
        "perfil de masa": "sigue la velocidad de la mano",
        "grano": "las fibras que se rompen, parejas; en el cartón, más densas en cada onda (50 a 70 por segundo), sin golpes",
        "allure": "el temblor de la mano; un cortacartón más grande corta más largo",
    },
    "domino": {
        "gesto": "una ficha que choca con otra",
        "tipo": "impulsivo, casi tónico",
        "masa": "casi una nota: los modos de una barra (1 : 2,76 : 5,40), muy amortiguados; ficha más chica, más aguda [tamaño]",
        "dinámica": "clac seco, de 15 a 25 ms",
        "timbre armónico": "brillante, de plástico duro o hueso [luz]",
        "perfil melódico": "ninguno",
        "perfil de masa": "se cierra rápido",
        "grano": "en una fila que cae: una cascada de clacs",
        "allure": "ninguna; la fila que cae acelera y se estabiliza",
    },
    "lapiz": {
        "gesto": "escribir sobre papel",
        "tipo": "sostenido, en trazos",
        "masa": "ruido suave del grafito, con un tinte grave de la hoja y la madera [tamaño]",
        "dinámica": "cada trazo crece y se apaga; dentro, la intensidad sigue las curvas de la letra",
        "timbre armónico": "un lápiz duro (claro) roza más agudo; uno blando (oscuro), más suave y opaco [luz]",
        "perfil melódico": "ninguno",
        "perfil de masa": "más rápido, más brillante",
        "grano": "fino y casi continuo: la textura del papel queda debajo del roce",
        "allure": "la de la mano: trazos de 0,12 a 0,4 s con curvas adentro",
    },
    "concha": {
        "gesto": "acercarla al oído: el mar",
        "tipo": "sostenido",
        "masa": "ruido ambiente teñido por las resonancias de la cavidad; concha más grande, mar más grave [tamaño]",
        "dinámica": "estable, entra y sale lento",
        "timbre armónico": "hueco, de cavidad [luz]",
        "perfil melódico": "ninguno",
        "perfil de masa": "ondula apenas",
        "grano": "ninguno",
        "allure": "lenta: olas de 3 a 6 s",
    },
    "cortahilachas": {
        "gesto": "descoser una costura",
        "tipo": "iterativo irregular",
        "masa": "casi tónica: cada hilo tenso que se corta es una cuerda pulsada muy breve [tamaño]",
        "dinámica": "un leve frote que tensa y un chasquido de 20 a 40 ms",
        "timbre armónico": "fino, con un tic de acero de la cuchilla [luz]",
        "perfil melódico": "cada hilo tiene su altura",
        "perfil de masa": "se cierra",
        "grano": "el frote del hilo antes de cortarse",
        "allure": "irregular: puntadas de 0,07 a 0,18 s",
    },
}


# ── Herramientas ──
def muestras(seg):
    return int(round(seg * SR))


def banco_modal(exc, frecs, caidas, amps):
    """Resonadores de dos polos excitados por `exc`: frecuencia (Hz), caída (s, a 1/e) y amplitud de cada modo."""
    y = np.zeros_like(exc)
    for f, tau, a in zip(frecs, caidas, amps):
        if f >= 0.45 * SR:
            continue
        r = np.exp(-1.0 / (tau * SR))
        w = 2 * np.pi * f / SR
        y += signal.lfilter([a * np.sin(w)], [1.0, -2 * r * np.cos(w), r * r], exc)
    return y


def medio_seno(dur):
    """Fuerza de contacto de un golpe: más corta, más dura y más brillante."""
    n = max(2, muestras(dur))
    return np.sin(np.pi * np.arange(n) / n)


def pasa_banda(x, f1, f2, orden=2):
    sos = signal.butter(orden, [f1, min(f2, 0.45 * SR)], btype="band", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def pasa_bajos(x, f, orden=2):
    return signal.sosfilt(signal.butter(orden, f, fs=SR, output="sos"), x)


def pasa_altos(x, f, orden=2):
    return signal.sosfilt(signal.butter(orden, f, btype="high", fs=SR, output="sos"), x)


def pasa_bajos_variable(x, fc):
    """Filtro de un polo cuya frecuencia de corte cambia en el tiempo (un perfil de masa)."""
    k = 1 - np.exp(-2 * np.pi * np.asarray(fc) / SR)
    y = np.empty_like(x)
    z = 0.0
    for i in range(len(x)):
        z += k[i] * (x[i] - z)
        y[i] = z
    return y


def deriva_lenta(n, hz, rng):
    """Ruido muy lento (una allure irregular): valores al azar cada 1/hz s, interpolados suavemente."""
    pasos = max(2, int(n / SR * hz) + 2)
    puntos = rng.standard_normal(pasos)
    x = np.linspace(0, pasos - 1, n)
    return np.interp(x, np.arange(pasos), puntos)


def normalizar(x, pico=0.89):
    m = np.max(np.abs(x))
    return x * (pico / m) if m > 0 else x


# ── Piedra ──

PESO, ASPEREZA = 0.12, 0.15    # cuánto pesa el golpe sordo y cuánto raspa el contacto
F0_PIEDRA, BRILLO_PIEDRA = 900, 1.0   # primer modo de la piedra de 97 mm (Hz) e inclinación del espectro


def piedra(tam_mm=97, luz=0.5, semilla=0, dur=0.4, peso=None):
    """Choque de una piedra pesada contra otra piedra.

    Una piedra no "suena a nota": su forma irregular y su material dan cientos de resonancias tan amortiguadas
    que se funden en un ruido coloreado, sin anillo (lo contrario del vidrio). El peso se oye en tres cosas:
    un contacto más largo (menos agudos), un golpe grave que se siente y casi ningún rebote.
    Suenan dos piedras a la vez: la que pasa por la cámara y la otra contra la que choca.
    """
    rng = np.random.default_rng(semilla)
    n = muestras(dur)
    escala = tam_mm / 97
    exc = np.zeros(n)

    # Contacto de Hertz: dura más mientras más pesada la piedra; una piedra clara es más dura (contacto más corto).
    contacto = (0.00018 + 0.00022 * (1 - luz)) * escala ** 0.6          # 97 mm: 0.2 a 0.4 ms
    golpes = [(0.0, 1.0)]
    if rng.random() < 0.6:                                              # a lo más un rebote chico
        golpes.append((rng.uniform(0.025, 0.045) * escala ** -0.3, rng.uniform(0.06, 0.15)))
    for t0, amp in golpes:
        p = medio_seno(contacto * rng.uniform(0.85, 1.15)) * amp
        i0 = muestras(t0)
        exc[i0:i0 + len(p)] += p

    y = np.zeros(n)
    for tam, mezcla, sem in [(tam_mm, 1.0, semilla), (110, 0.7, 1000 + semilla)]:   # esta piedra y la otra
        r = np.random.default_rng(sem)
        f0 = F0_PIEDRA * 97 / tam * r.uniform(0.9, 1.1)
        frecs = f0 * np.cumprod(np.r_[1, r.uniform(1.02, 1.12, 260)])
        frecs = frecs[frecs < 16000]
        q = r.uniform(6, 22, len(frecs))                                # muy amortiguadas: golpe, no nota
        # Un modo agudo resuena menos tiempo y radia menos: se compensa para que el choque tenga su "clac".
        amps = r.uniform(0.2, 1.0, len(frecs)) * (frecs / f0) ** (BRILLO_PIEDRA + 0.4 * luz)
        y += mezcla * banco_modal(exc, frecs, q / (np.pi * frecs), amps)

    y = normalizar(y)
    # El peso: un golpe sordo de ruido grave, sin nota (una resonancia pura sonaría a tambor, no a piedra).
    ti = np.arange(n) / SR
    fb = 260 * escala ** -0.6
    golpe = pasa_bajos(rng.standard_normal(n), fb, orden=4) * np.exp(-ti / (0.010 * escala ** 0.4))
    y += (PESO if peso is None else peso) * normalizar(golpe)
    # La aspereza: la superficie rugosa raspa en el instante del contacto.
    y += ASPEREZA * normalizar(pasa_banda(rng.standard_normal(n), 800, 6000) * np.exp(-ti / 0.003))
    return normalizar(y)


# ── Fósforo ──
def fosforo(tam_mm=75, luz=0.6, semilla=0):
    """Raspar y encender, en tres fases que se encadenan.

    1. Raspado: fricción de la cabeza contra la lija = muchos micro-impactos (partículas) que la mano acelera.
    2. Estallido: el fósforo se enciende de golpe; el ruido se abre y luego se cierra (perfil de masa).
    3. Llama: siseo agudo y "lamido" grave que tiemblan (allure irregular), con algún crepitar, y se apaga.
    """
    rng = np.random.default_rng(semilla)
    t_raspe, t_chispa = 0.20, 0.19
    llama = 1.3 * tam_mm / 75                          # más largo el fósforo, más dura la llama
    n = muestras(t_chispa + 0.35 + llama + 0.4)
    t = np.arange(n) / SR
    y = np.zeros(n)

    # 1. Raspado: impulsos de Poisson (stick-slip). La velocidad sube y cae: la mano acelera.
    nr = muestras(t_raspe)
    vel = np.sin(np.pi * np.linspace(0, 1, nr)) ** 0.7
    densidad = 2500 * vel                                   # impulsos por segundo
    imp = (rng.random(nr) < densidad / SR) * rng.exponential(1.0, nr)
    raspe = pasa_banda(imp, 1800, 9000) * (0.4 + 0.6 * vel)
    raspe += pasa_banda(rng.standard_normal(nr), 3000, 8000) * 0.05 * vel    # el roce continuo debajo
    y[:nr] += raspe * 2.2

    # 2. Estallido: ataque de 3 ms, ruido que se abre a 9 kHz y se cierra hacia 1.5 kHz.
    i0 = muestras(t_chispa)
    ne = muestras(0.45)
    te = np.arange(ne) / SR
    env = np.minimum(te / 0.003, 1) * np.exp(-te / 0.09)
    fc = 1500 + (7500 + 2000 * luz) * np.exp(-te / 0.07)
    est = pasa_bajos_variable(rng.standard_normal(ne), fc) * env * 1.6
    y[i0:i0 + ne] += est
    # Chispas: clics sueltos y agudos durante el encendido.
    for _ in range(rng.integers(14, 26)):
        k = i0 + muestras(rng.exponential(0.08))
        if k + 200 < n:
            c = pasa_altos(rng.standard_normal(200), 3000) * np.exp(-np.arange(200) / 25) * rng.uniform(0.2, 0.7)
            y[k:k + 200] += c

    # 3. Llama: siseo + lamido grave, ambos temblando; aparece mientras el estallido se apaga.
    i1 = i0 + muestras(0.05)
    nl = n - i1
    tl = np.arange(nl) / SR
    env_l = np.minimum(tl / 0.15, 1) * np.exp(-tl / (llama * 0.55))
    temblor = 1 + 0.45 * deriva_lenta(nl, 7, rng) + 0.2 * deriva_lenta(nl, 23, rng)
    temblor = np.clip(temblor, 0.1, None)
    siseo = pasa_banda(rng.standard_normal(nl), 1200, 2200 + 1800 * luz, orden=4) * 0.06
    lamido = pasa_bajos(rng.standard_normal(nl), 180, orden=4) * 0.9
    y[i1:] += (siseo + lamido) * temblor * env_l * 3.2           # unos 13 dB bajo el estallido: suave, pero se oye
    # Crepitar: la madera y el azufre que revientan, cada vez menos.
    tc = 0.0
    while True:
        tc += rng.exponential(0.22)
        if tc > llama:
            break
        k = i1 + muestras(tc)
        if k + 300 < n and rng.random() < np.exp(-tc / llama):
            c = pasa_banda(rng.standard_normal(300), 1200, 7000) * np.exp(-np.arange(300) / 40) * rng.uniform(0.1, 0.4)
            y[k:k + 300] += c

    y[-muestras(0.05):] *= np.linspace(1, 0, muestras(0.05))
    return normalizar(y)


# ── Reloj ──
# Proporciones de los modos de una placa circular libre (la tapa de la caja), con leves desviaciones.
PLACA = [1.0, 1.73, 2.33, 3.91, 4.11, 5.84, 6.67, 7.47]


def reloj(tam_mm=230, luz=0.5, latidos=5.0, dur=4.0, semilla=0):
    """El tic-tac del escape: un iterativo muy regular de clics diminutos.

    Cada latido son tres clics a pocos milisegundos (desbloqueo, impulso, caída): piezas de acero de un milímetro
    que se golpean dentro de la caja. Son clics secos y muy agudos, sin anillo; la caja solo les da un poco de
    cuerpo. El tic y el tac golpean distinto (otros tiempos y otro peso), como en un reloj real.
    """
    rng = np.random.default_rng(semilla)
    n = muestras(dur)
    caja_mm = 40 * tam_mm / 230                       # la caja es una fracción del reloj con su correa
    escala = 40 / caja_mm
    frecs = 5200 * escala * np.array(PLACA) * rng.uniform(0.97, 1.03, len(PLACA))
    q = rng.uniform(4, 12, len(frecs))                # secos: el clic se apaga en 1 ms
    base = rng.uniform(0.4, 1.0, len(frecs)) * (np.array(PLACA) ** (-0.8 + 0.6 * luz))

    salida = np.zeros(n)
    for lado in (0, 1):
        exc = np.zeros(n)
        clics = [(0.0, 0.3), (0.0024, 1.0), (0.0068, 0.5)] if lado == 0 else [(0.0, 0.2), (0.0031, 0.8), (0.0059, 0.6)]
        k = lado
        while True:
            tb = k / latidos * (1 + rng.normal(0, 0.0015))
            if tb + 0.01 >= dur:
                break
            for dt, a in clics:
                i = muestras(tb + dt + rng.normal(0, 0.0001))
                exc[i] += a * rng.uniform(0.85, 1.15)
            k += 2
        exc = pasa_altos(exc, 2500)
        peso = base * (1 + 0.6 * rng.uniform(-1, 1, len(base)))
        salida += banco_modal(exc, frecs, q / (np.pi * frecs), peso) + exc * 0.5
        # El cuerpo de la caja: un "tk" opaco, muy breve.
        salida += 0.25 * banco_modal(exc, [1900 * escala], [0.0012], [1.0])
    return normalizar(salida)


# ── Más herramientas ──
def golpecito(exc, t, dur, amp):
    """Suma a `exc` un golpe (medio seno) en el instante t."""
    p = medio_seno(dur) * amp
    i = muestras(t)
    if 0 <= i < len(exc):
        m = min(len(p), len(exc) - i)
        exc[i:i + m] += p[:m]


def racimo(rng, f0, fmax, paso=(1.04, 1.2), q=(6, 15), inclinacion=0.0):
    """Un racimo denso de modos inarmónicos (materiales irregulares): frecuencias, caídas y amplitudes."""
    frecs = f0 * np.cumprod(np.r_[1, rng.uniform(*paso, 300)])
    frecs = frecs[frecs < fmax]
    qs = rng.uniform(*q, len(frecs))
    amps = rng.uniform(0.3, 1.0, len(frecs)) * (frecs / f0) ** inclinacion
    return frecs, qs / (np.pi * frecs), amps


def karplus(f, dur, amortiguacion, rng):
    """Cuerda pulsada (Karplus-Strong): un ruido que recircula por un retardo de un período y se va filtrando."""
    n, N = muestras(dur), max(2, int(round(SR / f)))
    buf = rng.uniform(-1, 1, N)
    buf -= buf.mean()                                  # sin componente continua: si no, deja una cola grave
    y = np.empty(n)
    for i in range(n):
        k = i % N
        y[i] = buf[k]
        buf[k] = amortiguacion * 0.5 * (buf[k] + buf[(k + 1) % N])
    return y


# ── Fósforo quemado ──
def fosforo_quemado(tam_mm=75, luz=0.25, semilla=0):
    """El palito carbonizado que se quiebra: un crujido de micro-fracturas y la ceniza que se desmorona.

    El carbón casi no resuena: sus modos están tan amortiguados que el quiebre es un crujido sin altura.
    """
    rng = np.random.default_rng(semilla)
    n = muestras(0.6)
    exc = np.zeros(n)
    t = 0.004
    for _ in range(rng.integers(3, 8)):                    # micro-fracturas que se encadenan
        golpecito(exc, t, rng.uniform(0.00006, 0.00014), rng.uniform(0.3, 1.0))
        t += rng.exponential(0.005)
    frecs, caidas, amps = racimo(rng, 1400 * 75 / tam_mm, 12000, q=(3, 9), inclinacion=-0.2 - 0.5 * (1 - luz))
    y = normalizar(banco_modal(exc, frecs, caidas, amps) + pasa_altos(exc, 1500) * 0.4)
    # Ceniza: partículas diminutas, cada vez más escasas.
    ceniza = np.zeros(n)
    tc = 0.03
    while tc < 0.5:
        tc += rng.exponential(1 / (140 * np.exp(-(tc - 0.03) / 0.12) + 4))
        golpecito(ceniza, tc, 0.00005, rng.exponential(0.5))
    y += 0.25 * normalizar(pasa_banda(ceniza, 2000, 9000))
    return normalizar(y)


# ── Cortacartón ──
def sin_golpes(x, margen_db=6):
    """Suaviza los picos sueltos: si un milisegundo sube más de `margen_db` sobre los 30 ms que lo rodean, se baja.

    Respeta las pulsaciones lentas (como las ondas del cartón), que quedan bajo ese margen.
    """
    rapido = np.sqrt(np.convolve(x ** 2, np.ones(48) / 48, "same")) + 1e-9
    lento = np.sqrt(np.convolve(x ** 2, np.ones(1440) / 1440, "same")) + 1e-9
    g = np.minimum(1.0, 10 ** (margen_db / 20) * lento / rapido)
    g = np.convolve(g, np.ones(48) / 48, "same")                       # la ganancia cambia sin chasquidos
    return x * g


def cortacarton(tam_mm=210, luz=0.5, semilla=0, material="papel", dur=None):
    """Cortar con la hoja: un sostenido con grano que sigue el gesto de la mano.

    La hoja avanza rompiendo fibras una a una (partículas cuya densidad sigue la velocidad de la mano),
    con un roce continuo debajo; la hoja de papel o la lámina de cartón tiñen ese ruido.
    - papel: un "shhhk" fino y agudo; al final la hoja se suelta y aletea.
    - cartón corrugado: más grave y áspero; la hoja cruza las ondas del cartón (cada 3,5 mm) y eso da el "krrrrk".
    Un cortacartón más grande corta con más fuerza (más grave y más largo); más luz, más brillo.
    Sin golpes: ni pinchazo al entrar ni golpes en las ondas; el corte entra y sale con la mano.
    """
    rng = np.random.default_rng(semilla)
    papel = material == "papel"
    fuerza = (tam_mm / 210) ** 0.5
    largo = dur or (0.55 if papel else 0.85) * fuerza * rng.uniform(0.9, 1.1)
    t0 = 0.03
    n = muestras(t0 + largo + 0.35)

    # La mano: arranca, toma velocidad y frena; con el temblor de la mano encima.
    vel = np.zeros(n)
    i0, i1 = muestras(t0), muestras(t0 + largo)
    u = np.linspace(0, 1, i1 - i0)
    vel[i0:i1] = np.sin(np.pi * u) ** 1.1 * np.clip(1 + 0.18 * deriva_lenta(i1 - i0, 14, rng), 0.3, None)   # entra suave

    if papel:
        tasa, banda, f_hoja, q_hoja = 9000, (1800, 6500 + 4000 * luz), 1300, (2, 5)
    else:
        tasa, banda, f_hoja, q_hoja = 6000, (600, 3800 + 2500 * luz), 750 / fuerza, (2, 5)
    # Despacio se rompen menos fibras y más suave: si no, al empezar cada una sonaría sola, como un golpecito.
    fibras = (rng.random(n) < vel * tasa / SR) * np.abs(rng.normal(0, 1, n)) * vel

    if not papel:
        # Las ondas del cartón: la hoja sube y baja por cada una; la densidad de roturas pulsa con ellas.
        v_max, paso = 0.22, 0.0035                          # m/s de la mano, mm entre ondas
        fase = np.cumsum(2 * np.pi * vel * v_max / paso / SR)
        onda = (0.5 + 0.5 * np.cos(fase)) ** 2
        hondura = np.clip(vel, 0, 1) ** 1.5                 # despacio, las ondas llegan sueltas y sonarían a golpe: se alisan
        fibras *= 1 - 0.6 * hondura + 1.2 * hondura * onda   # solo densidad: más roturas en la cresta, sin golpe

    y = pasa_banda(fibras, *banda)
    y += pasa_banda(rng.standard_normal(n), banda[0] * 1.3, banda[1]) * vel * (0.10 if papel else 0.06)
    # La lámina tiñe el ruido: resonancias muy anchas (papel o cartón no "suenan a nota").
    fr, cd, am = racimo(rng, f_hoja, 9000, paso=(1.15, 1.5), q=q_hoja, inclinacion=-0.3)
    y = normalizar(y) + 0.35 * normalizar(banco_modal(y, fr, cd, am))

    # Al terminar, el papel se suelta: un susurro agudo y breve, no un golpe.
    if papel:
        ta = np.arange(n) / SR - (t0 + largo * 0.95)
        susurro = pasa_banda(rng.standard_normal(n), 1500, 6000) * np.where(ta > 0, np.exp(-ta / 0.08) * np.minimum(ta / 0.03, 1), 0)
        y += 0.12 * normalizar(susurro)
    return normalizar(sin_golpes(pasa_altos(y, 200)))      # nada de retumbe grave ni picos sueltos


# ── Dominó ──
BARRA = [1.0, 2.756, 5.404, 8.933]        # modos de una barra libre en sus dos extremos


def domino(tam_mm=66, luz=0.8, semilla=0):
    """Una ficha que choca con otra: casi una nota, pero muy amortiguada (plástico duro o hueso, no vidrio).

    Cada ficha es una barra: sus modos guardan las proporciones 1 : 2,76 : 5,40 : 8,93. Suenan las dos fichas.
    """
    rng = np.random.default_rng(semilla)
    n = muestras(0.25)
    exc = np.zeros(n)
    golpecito(exc, 0.002, 0.00006 + 0.0001 * (1 - luz), 1.0)
    y = np.zeros(n)
    for tam, mezcla in ((tam_mm, 1.0), (66 * rng.uniform(0.95, 1.05), 0.8)):
        f0 = 2600 * 66 / tam * rng.uniform(0.96, 1.04)
        frecs = f0 * np.array(BARRA) * rng.uniform(0.98, 1.02, 4)
        q = rng.uniform(18, 35, 4)                          # menos de 4 ms de caída: clac, no campanita
        y += mezcla * banco_modal(exc, frecs, q / (np.pi * frecs), [1.0, 0.7, 0.4, 0.25])
        fr, cd, am = racimo(rng, f0 * 0.7, 15000, q=(5, 12), inclinacion=-0.3)
        y += 0.5 * mezcla * banco_modal(exc, fr, cd, am)    # el resto del cuerpo de la ficha, sin altura
    ti = np.arange(n) / SR
    y = normalizar(y) + 0.06 * normalizar(pasa_bajos(rng.standard_normal(n), 400) * np.exp(-ti / 0.004))   # la mesa, apenas
    return normalizar(y)


def domino_fila(cantidad=10, tam_mm=66, semilla=0):
    """Una fila de dominós que cae: la cadena acelera y se estabiliza."""
    rng = np.random.default_rng(semilla)
    pasos = 0.09 * np.exp(-np.arange(cantidad) / 3) + 0.055
    tiempos = np.r_[0, np.cumsum(pasos[:-1])] * rng.uniform(0.95, 1.05, cantidad)
    n = muestras(tiempos[-1] + 0.3)
    y = np.zeros(n)
    for i, t in enumerate(tiempos):
        d = domino(tam_mm * rng.uniform(0.97, 1.03), 0.8, semilla * 100 + i) * rng.uniform(0.6, 1.0)
        k = muestras(t)
        y[k:k + len(d)] += d[:n - k]
    return normalizar(y)


# ── Lápiz ──
def lapiz(tam_mm=220, luz=0.6, semilla=0, dur=2.2):
    """Escribir sobre papel: un roce continuo y suave del grafito que sigue el gesto de la mano.

    Dentro de cada trazo la velocidad cambia (la mano dibuja curvas) y con ella el roce; la textura del papel
    queda como una capa fina debajo, no como granos sueltos. La hoja apoyada en la mesa da un leve cuerpo grave.
    La luz es la dureza de la mina: un lápiz claro (duro) roza más agudo; uno oscuro (blando), más suave y opaco.
    """
    rng = np.random.default_rng(semilla)
    n = muestras(dur)
    vel = np.zeros(n)
    t = 0.05
    while t < dur - 0.1:
        largo = rng.uniform(0.12, 0.4)
        i0, i1 = muestras(t), min(n, muestras(t + largo))
        m = i1 - i0
        curvas = np.clip(1 + 0.35 * deriva_lenta(m, 9, rng), 0.25, None)        # la mano dibuja curvas
        vel[i0:i1] = np.sin(np.pi * np.linspace(0, 1, m)) ** 1.5 * curvas * rng.uniform(0.6, 1.0)
        t += largo + (rng.uniform(0.12, 0.25) if rng.random() < 0.2 else rng.uniform(0.02, 0.07))   # levantar o seguir
    vel = np.convolve(vel, np.ones(240) / 240, "same")                      # sin bordes bruscos

    agudo = 3000 + 2600 * luz
    # El roce: ruido continuo cuya intensidad y brillo siguen la velocidad.
    roce = pasa_banda(rng.standard_normal(n), 900, agudo, orden=2) * vel
    roce += pasa_altos(rng.standard_normal(n), agudo * 0.8) * vel ** 1.5 * 0.25 * luz      # más rápido, más chirrido
    # La textura del papel: muchísimas partículas diminutas, apenas audibles.
    fibras = (rng.random(n) < vel * 16000 / SR) * np.abs(rng.normal(0, 1, n))
    textura = pasa_banda(fibras, 2000, agudo + 1000) * 0.6
    y = normalizar(roce) + 0.12 * normalizar(textura)
    # La hoja sobre la mesa y la madera del lápiz: un tinte grave y muy ancho.
    cuerpo = [450, 1100 * (220 / tam_mm) ** 0.5]
    y += 0.12 * normalizar(banco_modal(y, cuerpo, 3 / (np.pi * np.array(cuerpo)), [1, .6]))
    return normalizar(y)


# ── Concha ──
def concha(tam_mm=149, luz=0.7, semilla=0, dur=6.0):
    """El mar en la concha: el ruido del cuarto teñido por las resonancias de la cavidad.

    La cavidad realza unas pocas bandas anchas (sin nota clara); más grande la concha, más grave el mar.
    Las olas son una ondulación lenta de la intensidad.
    """
    rng = np.random.default_rng(semilla)
    n = muestras(dur)
    blanco = rng.standard_normal(n)
    rosa = signal.lfilter([0.049922, -0.095993, 0.050613, -0.004408], [1, -2.494956, 2.017265, -0.522189], blanco)
    f0 = 480 * 149 / tam_mm
    frecs = f0 * np.array([1, 1.85, 2.9, 4.3, 6.1]) * rng.uniform(0.95, 1.05, 5)
    q = rng.uniform(6, 11, 5)
    y = banco_modal(rosa, frecs, q / (np.pi * frecs), [1, .8, .55, .4, .25 + 0.2 * luz])
    y = normalizar(y) + 0.15 * normalizar(pasa_bajos(rosa, 200))
    olas = 0.55 + 0.45 * np.clip(deriva_lenta(n, 0.22, rng), -1.5, 1.5) / 1.5
    entra = np.minimum(1, np.minimum(np.arange(n), n - np.arange(n)) / muestras(1.0))
    return normalizar(y * olas * entra)


# ── Cortahilachas ──
def cortahilachas(tam_mm=100, luz=0.5, semilla=0, puntadas=8):
    """Descoser una costura: en cada puntada el hilo se tensa (un leve frote) y se corta (una cuerda pulsada brevísima).

    Cada hilo tiene su altura (su tensión y su largo), como una cuerda; la cuchilla de acero agrega un tic.
    """
    rng = np.random.default_rng(semilla)
    tiempos = 0.05 + np.r_[0, np.cumsum(rng.uniform(0.07, 0.18, puntadas - 1))]
    n = muestras(tiempos[-1] + 0.2)
    y = np.zeros(n)
    for t in tiempos:
        # Tensión: un frote breve que crece.
        lt = rng.uniform(0.015, 0.04)
        i0 = max(0, muestras(t - lt))
        m = muestras(t) - i0
        frote = (rng.random(m) < np.linspace(0, 1, m) * 2500 / SR) * rng.exponential(1.0, m)
        y[i0:i0 + m] += pasa_banda(frote, 2500, 8000) * 0.25
        # El corte: cuerda pulsada que se apaga en 20 a 40 ms.
        f = rng.uniform(900, 2200) * (100 / tam_mm) ** 0.3
        cuerda = pasa_altos(karplus(f, 0.06, rng.uniform(0.86, 0.93), rng), 500)
        k = muestras(t)
        y[k:k + len(cuerda)] += cuerda[:n - k] * rng.uniform(0.6, 1.0)
        # La cuchilla: un tic de acero diminuto.
        e = np.zeros(muestras(0.01)); e[0] = 1
        tic = banco_modal(e, [7200, 11300], [0.0012, 0.0008], [1, .5]) * (0.15 + 0.2 * luz)
        y[k:k + len(tic)] += tic[:n - k]
    return normalizar(y)


OBJETOS = {
    "piedra": piedra, "fosforo": fosforo, "fosforo-quemado": fosforo_quemado, "reloj": reloj,
    "cortacarton": cortacarton, "domino": domino, "lapiz": lapiz, "concha": concha, "cortahilachas": cortahilachas,
}
