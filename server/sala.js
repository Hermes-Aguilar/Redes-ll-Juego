/**
 * Sala de juego (lobby).
 *
 * Hay una sola sala por servidor, con 2 a 4 jugadores. Esta clase solo guarda
 * el estado (quién está, quién es el anfitrión, si ya se está jugando); el envío
 * de mensajes por la red lo hace server/index.js.
 */
const MIN_JUGADORES = 2;
const MAX_JUGADORES = 4;

class Sala {
  constructor() {
    /** @type {Map<string, {id: string, usuario: string, entro: number, latencia: number|null}>} */
    this.jugadores = new Map(); // socket.id -> jugador (Map conserva el orden de llegada)
    this.anfitrionId = null;
    this.estado = 'espera'; // 'espera' | 'jugando'
  }

  get total() { return this.jugadores.size; }
  get llena() { return this.total >= MAX_JUGADORES; }
  get puedeIniciar() { return this.estado === 'espera' && this.total >= MIN_JUGADORES; }

  /**
   * Revisa si un jugador nuevo puede entrar.
   * @returns {string|null} mensaje de error o null si puede entrar
   */
  motivoRechazo() {
    if (this.estado === 'jugando') return 'Hay una partida en curso. ¡Espera a que termine y vuelve a entrar!';
    if (this.llena) return `La sala está llena (máximo ${MAX_JUGADORES} jugadores).`;
    return null;
  }

  agregar(id, usuario) {
    this.jugadores.set(id, { id, usuario, entro: Date.now(), latencia: null });
    // El primero en llegar es el anfitrión.
    if (!this.anfitrionId) this.anfitrionId = id;
  }

  /**
   * Quita a un jugador. Si era el anfitrión, el siguiente en antigüedad toma su lugar.
   * (Si a media partida quedan muy pocos, server/index.js decide cuándo detenerla.)
   */
  quitar(id) {
    if (!this.jugadores.delete(id)) return false;
    if (this.anfitrionId === id) {
      const siguiente = this.jugadores.keys().next();
      this.anfitrionId = siguiente.done ? null : siguiente.value;
    }
    return true;
  }

  tiene(id) { return this.jugadores.has(id); }
  esAnfitrion(id) { return this.anfitrionId === id; }

  actualizarLatencia(id, ms) {
    const jugador = this.jugadores.get(id);
    if (jugador) jugador.latencia = ms;
  }

  /** Datos públicos que se envían a los clientes en el evento 'lobby'. */
  resumen() {
    const anfitrion = this.jugadores.get(this.anfitrionId);
    return {
      jugadores: [...this.jugadores.values()].map(({ id, usuario, latencia }) => ({ id, usuario, latencia })),
      anfitrion: anfitrion ? anfitrion.usuario : null,
      anfitrionId: this.anfitrionId,
      estado: this.estado,
      min: MIN_JUGADORES,
      max: MAX_JUGADORES,
    };
  }
}

module.exports = { Sala, MIN_JUGADORES, MAX_JUGADORES };
