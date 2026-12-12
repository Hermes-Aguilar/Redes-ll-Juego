/**
 * Lógica de una partida de Duelo Numérico.
 *
 * El servidor es AUTORITATIVO: genera las preguntas, mide los tiempos con su
 * propio reloj y calcula los puntos. Los clientes solo muestran lo que reciben
 * y envían la opción que eligió el jugador. La respuesta correcta no se manda a
 * los clientes hasta que termina la ronda, así nadie puede verla antes.
 *
 * Flujo de eventos (servidor → todos los jugadores):
 *   prepararNivel → (nuevaPregunta → respuestaRecibida* → finRonda) × rondas
 *   → finNivel → … → finJuego
 */
const { generarPregunta, NIVELES } = require('./preguntas');

// Configuración (se puede cambiar con variables de entorno para pruebas rápidas).
const CONFIG = {
  rondasPorNivel: Number(process.env.RONDAS_POR_NIVEL) || 5,
  niveles: Math.min(Number(process.env.NIVELES) || NIVELES.length, NIVELES.length),
  tiempoRondaMs: Number(process.env.TIEMPO_RONDA_MS) || 15_000,
  pausaResultadosMs: Number(process.env.PAUSA_RESULTADOS_MS) || 5_000,
  cuentaInicioNivelMs: Number(process.env.CUENTA_NIVEL_MS) || 4_000,
  // Tolerancia: una respuesta que llega un poco después del límite (por la red)
  // todavía cuenta si el jugador la envió a tiempo.
  toleranciaMs: 300,
  // Compensación de latencia: se descuenta la mitad del RTT del jugador
  // (el tiempo que tardó su mensaje en llegar), hasta este máximo.
  maxCompensacionMs: 150,
};

const PUNTOS_BASE = 100;
const PUNTOS_VELOCIDAD = 50;
const PUNTOS_PRIMERO = 25;

// Mensajes de retroalimentación (siempre positivos). Solo se usan símbolos
// básicos (★ ⚡) porque los emojis a color no se ven en todas las computadoras.
const MENSAJES = {
  primero: ['¡Rapidísimo! Fuiste el primero ⚡', '¡Imparable! Nadie te ganó ★', '¡Velocidad de rayo! ⚡'],
  correcto: ['¡Excelente! ★', '¡Muy bien!', '¡Correcto, sigue así!', '¡Lo lograste! ★'],
  incorrecto: ['¡Casi! La próxima es tuya', '¡Buen intento! Sigue practicando', '¡No te rindas, vas muy bien!'],
  sinRespuesta: ['¡Se acabó el tiempo! La próxima ronda es tuya', '¡Ánimo! Intenta la siguiente'],
};
const elegir = (lista) => lista[Math.floor(Math.random() * lista.length)];

class Partida {
  /**
   * @param {{id: string, usuario: string}[]} jugadores
   * @param {object} red
   * @param {(evento: string, datos: object) => void} red.emitir  envía a todos los jugadores
   * @param {(id: string) => number|null} red.latencia  último RTT medido del jugador (ms)
   * @param {() => void} red.alTerminar  se llama cuando termina el juego
   */
  constructor(jugadores, red) {
    this.red = red;
    this.config = CONFIG;
    // Marcador acumulado: id -> { usuario, puntos, aciertos, activo }
    this.marcador = new Map(jugadores.map(({ id, usuario }) => [id, { usuario, puntos: 0, aciertos: 0, activo: true }]));
    this.nivel = 0;
    this.ronda = 0;
    this.rondaId = 0;
    this.pregunta = null;
    this.respuestas = new Map(); // id -> { opcion, tiempoMs }
    this.aceptandoRespuestas = false;
    this.temporizador = null;
    this.terminada = false;
    this.ultimoEvento = null; // para poner al día a quien se reconecta
  }

  /** Envía un evento a todos y recuerda el último de cada ronda/nivel. */
  emitir(evento, datos) {
    if (evento === 'prepararNivel' || evento === 'nuevaPregunta') this.ultimoEvento = { evento, datos };
    this.red.emitir(evento, datos);
  }

  iniciar() {
    this.siguienteNivel();
  }

  /** Detiene todos los temporizadores (por ejemplo, si se reinicia o se vacía la sala). */
  detener() {
    this.terminada = true;
    this.aceptandoRespuestas = false;
    clearTimeout(this.temporizador);
  }

  /** Programa la siguiente acción sin bloquear al servidor. */
  despues(ms, accion) {
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => { if (!this.terminada) accion(); }, ms);
  }

  get activos() {
    return [...this.marcador.entries()].filter(([, j]) => j.activo).map(([id]) => id);
  }

  // -------------------------------------------------------------------
  // Niveles y rondas
  // -------------------------------------------------------------------

  siguienteNivel() {
    this.nivel += 1;
    this.ronda = 0;
    const info = NIVELES[this.nivel - 1];
    this.emitir('prepararNivel', {
      nivel: this.nivel,
      totalNiveles: this.config.niveles,
      nombre: info.nombre,
      descripcion: info.descripcion,
      rondas: this.config.rondasPorNivel,
      empiezaEn: Date.now() + this.config.cuentaInicioNivelMs, // hora del servidor
    });
    this.despues(this.config.cuentaInicioNivelMs, () => this.nuevaPregunta());
  }

  nuevaPregunta() {
    this.ronda += 1;
    this.rondaId += 1;
    this.pregunta = generarPregunta(this.nivel);
    this.respuestas.clear();
    this.inicioRonda = Date.now();
    this.aceptandoRespuestas = true;

    // Se envía a todos al mismo tiempo. horaServidor y terminaEn permiten que cada
    // cliente dibuje la misma cuenta regresiva aunque su reloj esté desfasado.
    this.emitir('nuevaPregunta', {
      rondaId: this.rondaId,
      nivel: this.nivel,
      totalNiveles: this.config.niveles,
      ronda: this.ronda,
      rondas: this.config.rondasPorNivel,
      texto: this.pregunta.texto,
      opciones: this.pregunta.opciones, // ¡sin el índice de la correcta!
      tiempoLimite: this.config.tiempoRondaMs,
      horaServidor: this.inicioRonda,
      terminaEn: this.inicioRonda + this.config.tiempoRondaMs,
    });

    this.despues(this.config.tiempoRondaMs + this.config.toleranciaMs, () => this.cerrarRonda());
  }

  /**
   * Registra la respuesta de un jugador. Solo cuenta la primera y solo si es
   * de la ronda actual (descarta mensajes viejos que llegaron tarde por la red).
   * @returns {string|null} motivo de rechazo o null si se aceptó
   */
  responder(id, rondaId, opcion) {
    const recibido = Date.now();
    const jugador = this.marcador.get(id);
    if (!jugador || !jugador.activo) return 'No estás en esta partida.';
    if (!this.aceptandoRespuestas || rondaId !== this.rondaId) return 'Esa ronda ya terminó.';
    if (this.respuestas.has(id)) return 'Ya respondiste esta ronda.';
    if (!Number.isInteger(opcion) || opcion < 0 || opcion >= this.pregunta.opciones.length) return 'Opción no válida.';

    // Tiempo de respuesta medido con el reloj del servidor, compensando la latencia.
    const rtt = this.red.latencia(id) ?? 0;
    const compensacion = Math.min(rtt / 2, this.config.maxCompensacionMs);
    const tiempoMs = Math.max(0, recibido - this.inicioRonda - compensacion);
    if (tiempoMs > this.config.tiempoRondaMs) return 'Se acabó el tiempo.';

    this.respuestas.set(id, { opcion, tiempoMs });
    // Avisamos quién ya contestó, pero NO si acertó.
    this.emitir('respuestaRecibida', { usuario: jugador.usuario, respondieron: this.respuestas.size, total: this.activos.length });

    if (this.activos.every((jid) => this.respuestas.has(jid))) this.cerrarRonda();
    return null;
  }

  cerrarRonda() {
    if (!this.aceptandoRespuestas) return;
    this.aceptandoRespuestas = false;
    clearTimeout(this.temporizador);

    const { correcta, opciones } = this.pregunta;
    const limite = this.config.tiempoRondaMs;

    // El más rápido de los que acertaron gana el bono de "primero".
    let primeroId = null;
    for (const [id, r] of this.respuestas) {
      if (r.opcion === correcta && (primeroId === null || r.tiempoMs < this.respuestas.get(primeroId).tiempoMs)) {
        primeroId = id;
      }
    }

    const resultados = [];
    for (const [id, jugador] of this.marcador) {
      if (!jugador.activo) continue;
      const r = this.respuestas.get(id);
      const acerto = !!r && r.opcion === correcta;
      let puntos = 0;
      let mensaje;
      if (acerto) {
        // Más rápido = más bono: de +50 (instantáneo) a +0 (al final del tiempo).
        puntos = PUNTOS_BASE + Math.round(PUNTOS_VELOCIDAD * (1 - r.tiempoMs / limite));
        if (id === primeroId) puntos += PUNTOS_PRIMERO;
        jugador.aciertos += 1;
        mensaje = elegir(id === primeroId && this.respuestas.size > 1 ? MENSAJES.primero : MENSAJES.correcto);
      } else {
        mensaje = elegir(r ? MENSAJES.incorrecto : MENSAJES.sinRespuesta);
      }
      jugador.puntos += puntos;
      resultados.push({
        id,
        usuario: jugador.usuario,
        opcion: r ? r.opcion : null,
        acerto,
        primero: id === primeroId,
        tiempoMs: r ? Math.round(r.tiempoMs) : null,
        puntos,
        mensaje,
      });
    }

    const ultimaRonda = this.ronda >= this.config.rondasPorNivel;
    this.emitir('finRonda', {
      rondaId: this.rondaId,
      nivel: this.nivel,
      ronda: this.ronda,
      correcta,
      valorCorrecto: opciones[correcta],
      texto: this.pregunta.texto,
      resultados,
      marcador: this.marcadorOrdenado(),
      siguiente: ultimaRonda ? 'finNivel' : 'pregunta',
      siguienteEn: Date.now() + this.config.pausaResultadosMs,
    });

    this.despues(this.config.pausaResultadosMs, () => (ultimaRonda ? this.terminarNivel() : this.nuevaPregunta()));
  }

  terminarNivel() {
    const ultimoNivel = this.nivel >= this.config.niveles;
    if (ultimoNivel) {
      this.terminarJuego();
      return;
    }
    this.emitir('finNivel', {
      nivel: this.nivel,
      nombre: NIVELES[this.nivel - 1].nombre,
      marcador: this.marcadorOrdenado(),
      mensaje: `¡Nivel ${this.nivel} completado! Prepárense para el nivel ${this.nivel + 1}`,
      siguienteEn: Date.now() + this.config.pausaResultadosMs,
    });
    this.despues(this.config.pausaResultadosMs, () => this.siguienteNivel());
  }

  terminarJuego() {
    this.detener();
    const marcador = this.marcadorOrdenado();
    const mejor = marcador.length ? marcador[0].puntos : 0;
    const ganadores = marcador.filter((j) => j.puntos === mejor).map((j) => j.usuario);
    this.emitir('finJuego', {
      marcador,
      ganadores,
      mensaje: ganadores.length > 1
        ? `¡Empate entre ${ganadores.join(' y ')}! ¡Todos jugaron increíble!`
        : `¡${ganadores[0]} gana el Duelo Numérico! ¡Gran partida a todos!`,
    });
    this.red.alTerminar();
  }

  // -------------------------------------------------------------------
  // Jugadores que salen a media partida
  // -------------------------------------------------------------------

  quitarJugador(id) {
    const jugador = this.marcador.get(id);
    if (!jugador) return;
    jugador.activo = false;
    this.respuestas.delete(id);
    // Si los que quedan ya respondieron, no tiene caso esperar al reloj.
    if (this.aceptandoRespuestas && this.activos.length && this.activos.every((jid) => this.respuestas.has(jid))) {
      this.cerrarRonda();
    }
  }

  // -------------------------------------------------------------------
  // Jugadores que se reconectan
  // -------------------------------------------------------------------

  /** ¿Este usuario estaba en la partida y se desconectó? */
  puedeReincorporar(usuario) {
    if (this.terminada) return false;
    const u = usuario.toLowerCase();
    return [...this.marcador.values()].some((j) => !j.activo && j.usuario.toLowerCase() === u);
  }

  /** Lo devuelve a la partida con sus puntos, bajo su nueva conexión (nuevo id). */
  reincorporar(nuevoId, usuario) {
    const u = usuario.toLowerCase();
    for (const [id, j] of this.marcador) {
      if (!j.activo && j.usuario.toLowerCase() === u) {
        this.marcador.delete(id);
        this.marcador.set(nuevoId, { ...j, activo: true });
        return true;
      }
    }
    return false;
  }

  puntosDe(id) {
    return this.marcador.get(id)?.puntos ?? 0;
  }

  /**
   * Lo que necesita ver alguien que se acaba de reconectar: la pregunta en curso
   * (con su misma hora de término) o la presentación del nivel.
   */
  estadoActual() {
    if (!this.ultimoEvento) return null;
    const { evento, datos } = this.ultimoEvento;
    if (evento === 'nuevaPregunta' && !this.aceptandoRespuestas) return null;
    if (evento === 'prepararNivel' && datos.empiezaEn < Date.now()) return null;
    return { evento, datos };
  }

  marcadorOrdenado() {
    return [...this.marcador.entries()]
      .filter(([, j]) => j.activo)
      .map(([id, j]) => ({ id, usuario: j.usuario, puntos: j.puntos, aciertos: j.aciertos }))
      .sort((a, b) => b.puntos - a.puntos);
  }
}

module.exports = { Partida, CONFIG };
