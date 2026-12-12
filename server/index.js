/**
 * Duelo Numérico — servidor principal.
 *
 * Arquitectura cliente-servidor:
 *  - Express sirve los archivos del cliente (carpeta public/) por HTTP.
 *  - Socket.IO mantiene una conexión persistente (WebSocket sobre TCP) con cada
 *    navegador. Por ella viajan los eventos del juego en ambos sentidos.
 *
 * Todo corre en un solo proceso de Node.js: el ciclo de eventos atiende a todos
 * los clientes de forma concurrente sin necesidad de crear un hilo por jugador.
 */
const crypto = require('node:crypto');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const { Server } = require('socket.io');
const auth = require('./auth');
const { Sala, MIN_JUGADORES, MAX_JUGADORES } = require('./sala');
const { Partida } = require('./juego');

const PUERTO = Number(process.env.PORT) || 3000;

const app = express();
app.use(express.static(path.join(__dirname, '..', 'public')));

// Un solo servidor HTTP atiende las páginas y la conexión de Socket.IO.
const servidorHttp = http.createServer(app);
const io = new Server(servidorHttp);

/** Número de clientes conectados (el que se desconecta ya no se cuenta). */
const totalConectados = () => io.of('/').sockets.size;

// Sesiones activas: clave de usuario -> id del socket. Evita entrar dos veces
// con la misma cuenta desde computadoras distintas.
const sesiones = new Map();

// Protección contra adivinar contraseñas: tras MAX_FALLOS logins fallidos,
// el socket debe esperar ESPERA_MS antes de volver a intentar.
const MAX_FALLOS = 5;
const ESPERA_MS = 30_000;
const intentosFallidos = new Map(); // socket.id -> { fallos, hasta }

function contarFallo(socket) {
  const info = intentosFallidos.get(socket.id) || { fallos: 0, hasta: 0 };
  info.fallos += 1;
  if (info.fallos >= MAX_FALLOS) {
    info.hasta = Date.now() + ESPERA_MS;
    info.fallos = 0;
  }
  intentosFallidos.set(socket.id, info);
}

/** Si el socket está en espera, le avisa y devuelve true. */
function bloqueado(socket) {
  const info = intentosFallidos.get(socket.id);
  if (info && info.hasta > Date.now()) {
    const segundos = Math.ceil((info.hasta - Date.now()) / 1000);
    socket.emit('error', { mensaje: `Demasiados intentos. Espera ${segundos} s y vuelve a intentar.` });
    return true;
  }
  return false;
}

// Tokens de sesión: al iniciar sesión el servidor entrega un token aleatorio.
// Si la conexión se cae (Wi-Fi, recarga de página), el cliente se reconecta y
// manda el token para volver a entrar sin escribir la contraseña.
const DURACION_TOKEN_MS = 3 * 60 * 60 * 1000; // 3 horas
const tokens = new Map(); // token -> { usuario, expira }

function olvidarTokens(usuario) {
  for (const [t, info] of tokens) if (auth.clave(info.usuario) === auth.clave(usuario)) tokens.delete(t);
}

function crearToken(usuario) {
  olvidarTokens(usuario); // un usuario solo tiene un token válido a la vez
  const token = crypto.randomBytes(24).toString('hex');
  tokens.set(token, { usuario, expira: Date.now() + DURACION_TOKEN_MS });
  return token;
}

function usuarioDeToken(token) {
  const info = typeof token === 'string' ? tokens.get(token) : null;
  if (!info) return null;
  if (info.expira < Date.now()) { tokens.delete(token); return null; }
  return info.usuario;
}

/**
 * Pasos comunes de 'login' y 'reanudar' una vez que sabemos quién es el usuario.
 * @returns {string|null} motivo de rechazo, o null si entró
 */
function iniciarSesion(socket, usuario) {
  if (sesiones.has(auth.clave(usuario))) return 'Esa cuenta ya está jugando en otra computadora.';
  // A media partida solo pueden entrar quienes ya estaban jugando y se desconectaron.
  const regresa = Boolean(partida?.puedeReincorporar(usuario)) && !sala.llena;
  if (sala.motivoRechazo() && !regresa) return sala.motivoRechazo();

  socket.data.usuario = usuario;
  sesiones.set(auth.clave(usuario), socket.id);
  intentosFallidos.delete(socket.id);
  socket.emit('loginResultado', { ok: true, mensaje: `¡Hola, ${usuario}!`, usuario, token: crearToken(usuario) });
  entrarASala(socket);
  if (regresa) reincorporar(socket);
  return null;
}

/**
 * @param {boolean} olvidarToken true si el jugador cerró sesión a propósito;
 *   false si solo se cayó la conexión (puede volver con su token).
 */
function cerrarSesion(socket, olvidarToken) {
  const usuario = socket.data.usuario;
  if (!usuario) return;
  // Solo borramos la sesión si pertenece a este mismo socket.
  if (sesiones.get(auth.clave(usuario)) === socket.id) sesiones.delete(auth.clave(usuario));
  if (olvidarToken) olvidarTokens(usuario);
  salirDeSala(socket);
  socket.data.usuario = null;
  console.log(`[sesión] ${usuario} ${olvidarToken ? 'cerró sesión' : 'perdió la conexión'}`);
}

// ---------------------------------------------------------------------
// Sala (lobby)
// ---------------------------------------------------------------------

const sala = new Sala();
// Nombre del "room" de Socket.IO: un mensaje enviado a este room llega a todos
// los jugadores de la sala, pero no a quienes solo están en la pantalla de login.
const ROOM_SALA = 'sala';

/** Envía el estado actual de la sala a todos sus jugadores. */
function emitirLobby() {
  io.to(ROOM_SALA).emit('lobby', sala.resumen());
}

function entrarASala(socket) {
  sala.agregar(socket.id, socket.data.usuario);
  socket.join(ROOM_SALA);
  console.log(`[sala] entra ${socket.data.usuario} (${sala.total}/${MAX_JUGADORES}, anfitrión: ${sala.resumen().anfitrion})`);
  emitirLobby();
}

// Si a media partida quedan menos de 2 jugadores, esperamos este tiempo a que
// alguien se reconecte antes de detenerla.
const GRACIA_RECONEXION_MS = Number(process.env.GRACIA_RECONEXION_MS) || 20_000;
let temporizadorAbandono = null;

function salirDeSala(socket) {
  if (!sala.quitar(socket.id)) return;
  socket.leave(ROOM_SALA);
  console.log(`[sala] sale ${socket.data.usuario} (${sala.total}/${MAX_JUGADORES}, anfitrión: ${sala.resumen().anfitrion})`);
  if (partida) {
    partida.quitarJugador(socket.id); // la partida sigue con los demás
    if (sala.total === 0) {
      terminarPartida();
    } else if (sala.total < MIN_JUGADORES && !temporizadorAbandono) {
      const segundos = Math.round(GRACIA_RECONEXION_MS / 1000);
      io.to(ROOM_SALA).emit('error', { mensaje: `Un jugador perdió la conexión. Lo esperamos ${segundos} s…` });
      temporizadorAbandono = setTimeout(() => {
        temporizadorAbandono = null;
        if (!partida || sala.total >= MIN_JUGADORES) return;
        terminarPartida();
        io.to(ROOM_SALA).emit('error', { mensaje: 'Quedan muy pocos jugadores. La partida se detuvo; esperen a que entre alguien más.' });
        emitirLobby();
      }, GRACIA_RECONEXION_MS);
    }
  }
  emitirLobby();
}

/** Devuelve a la partida a un jugador que se había desconectado, con sus puntos. */
function reincorporar(socket) {
  partida.reincorporar(socket.id, socket.data.usuario);
  if (temporizadorAbandono && sala.total >= MIN_JUGADORES) {
    clearTimeout(temporizadorAbandono);
    temporizadorAbandono = null;
  }
  console.log(`[partida] ${socket.data.usuario} regresó a la partida`);
  socket.emit('partidaIniciada', { ...sala.resumen(), misPuntos: partida.puntosDe(socket.id) });
  const estado = partida.estadoActual();
  if (estado) socket.emit(estado.evento, estado.datos);
  socket.to(ROOM_SALA).emit('error', { mensaje: `¡${socket.data.usuario} regresó a la partida!` });
}

// ---------------------------------------------------------------------
// Partida
// ---------------------------------------------------------------------

/** @type {Partida|null} */
let partida = null;

function comenzarPartida() {
  sala.estado = 'jugando';
  const jugadores = sala.resumen().jugadores;
  partida = new Partida(jugadores, {
    // Todos los eventos de la partida van al room de la sala.
    emitir: (evento, datos) => io.to(ROOM_SALA).emit(evento, datos),
    latencia: (id) => sala.jugadores.get(id)?.latencia ?? null,
    alTerminar: () => {
      console.log('[partida] terminó');
      clearTimeout(temporizadorAbandono);
      temporizadorAbandono = null;
      partida = null;
      sala.estado = 'espera';
      emitirLobby(); // ya pueden volver a jugar o entrar jugadores nuevos
    },
  });
  io.to(ROOM_SALA).emit('partidaIniciada', sala.resumen());
  partida.iniciar();
}

function terminarPartida() {
  clearTimeout(temporizadorAbandono);
  temporizadorAbandono = null;
  if (!partida) return;
  partida.detener();
  partida = null;
  sala.estado = 'espera';
}

io.on('connection', (socket) => {
  const origen = socket.handshake.address;
  console.log(`[+] Cliente conectado: ${socket.id} desde ${origen} (total: ${totalConectados()})`);

  // Avisamos a todos cuántos clientes hay conectados.
  io.emit('conectados', { total: totalConectados() });

  /**
   * Registra un evento protegido: si el manejador falla (por ejemplo, porque un
   * cliente mandó datos raros), se registra el error y el servidor sigue vivo
   * para los demás jugadores.
   */
  const on = (evento, manejador) => socket.on(evento, (...args) => {
    const reportar = (err) => console.error(`[error] evento '${evento}' de ${socket.id}:`, err);
    try {
      const resultado = manejador(...args);
      if (resultado && typeof resultado.catch === 'function') resultado.catch(reportar);
    } catch (err) {
      reportar(err);
    }
  });

  /**
   * Sincronización de reloj: el cliente envía su hora local y el servidor
   * responde con la suya. Con el tiempo de ida y vuelta (RTT) el cliente estima
   * la latencia y la diferencia entre su reloj y el del servidor, para que la
   * cuenta regresiva se vea igual en todas las pantallas.
   */
  on('sincronizarReloj', (horaCliente, ultimoRtt, responder) => {
    if (typeof responder !== 'function') return;
    responder({ horaCliente, horaServidor: Date.now() });

    // El cliente también reporta la última latencia que midió; la mostramos
    // en el lobby para que todos vean la calidad de conexión de cada jugador.
    if (Number.isFinite(ultimoRtt) && sala.tiene(socket.id)) {
      sala.actualizarLatencia(socket.id, Math.max(0, Math.round(ultimoRtt)));
      if (sala.estado === 'espera') emitirLobby();
    }
  });

  // ---------------------------------------------------------------------
  // Registro y autenticación
  // ---------------------------------------------------------------------

  on('registro', async (datos) => {
    const { usuario, password } = datos || {};
    try {
      const resultado = await auth.registrar(usuario, password);
      console.log(`[registro] ${usuario}: ${resultado.ok ? 'creado' : resultado.mensaje}`);
      socket.emit('registroResultado', resultado);
    } catch (err) {
      console.error('[registro] Error:', err);
      socket.emit('registroResultado', { ok: false, mensaje: 'Error del servidor. Intenta otra vez.' });
    }
  });

  on('login', async (datos) => {
    if (bloqueado(socket)) return;
    if (socket.data.usuario) {
      socket.emit('loginResultado', { ok: false, mensaje: 'Ya iniciaste sesión.' });
      return;
    }
    const { usuario, password } = datos || {};
    try {
      const resultado = await auth.autenticar(usuario, password);
      if (!resultado.ok) {
        contarFallo(socket);
        console.log(`[login] ${usuario}: ${resultado.mensaje}`);
        socket.emit('loginResultado', resultado);
        return;
      }
      if (socket.data.usuario) return; // llegó otro login mientras verificábamos
      // Contraseña correcta; falta ver si puede entrar a la sala ahora
      // (sala llena, partida en curso o cuenta abierta en otra computadora).
      const rechazo = iniciarSesion(socket, resultado.usuario);
      console.log(`[login] ${usuario}: ${rechazo || 'sesión iniciada'}`);
      if (rechazo) socket.emit('loginResultado', { ok: false, mensaje: rechazo });
    } catch (err) {
      console.error('[login] Error:', err);
      socket.emit('loginResultado', { ok: false, mensaje: 'Error del servidor. Intenta otra vez.' });
    }
  });

  // Reconexión: el cliente manda el token que recibió al iniciar sesión.
  on('reanudar', (datos) => {
    if (socket.data.usuario) return;
    const usuario = usuarioDeToken(datos?.token);
    if (!usuario) {
      socket.emit('loginResultado', { ok: false, mensaje: 'Tu sesión terminó. Inicia sesión de nuevo.', reanudar: true });
      return;
    }
    const rechazo = iniciarSesion(socket, usuario);
    console.log(`[reanudar] ${usuario}: ${rechazo || 'reconectado'}`);
    if (rechazo) socket.emit('loginResultado', { ok: false, mensaje: rechazo, reanudar: true });
  });

  on('cerrarSesion', () => cerrarSesion(socket, true));

  // Solo el anfitrión puede iniciar, y solo con 2 a 4 jugadores en la sala.
  on('iniciarPartida', () => {
    if (!sala.tiene(socket.id)) return;
    if (!sala.esAnfitrion(socket.id)) {
      socket.emit('error', { mensaje: 'Solo el anfitrión puede iniciar la partida.' });
      return;
    }
    if (!sala.puedeIniciar) {
      socket.emit('error', { mensaje: 'Se necesitan al menos 2 jugadores para empezar.' });
      return;
    }
    console.log(`[sala] ${socket.data.usuario} inició la partida con ${sala.total} jugadores`);
    comenzarPartida();
  });

  // Respuesta a una pregunta. Solo se manda la opción elegida; el servidor
  // decide si es correcta y cuánto tardó, con su propio reloj.
  on('respuesta', (datos) => {
    if (!partida || !sala.tiene(socket.id)) return;
    const { rondaId, opcion } = datos || {};
    const rechazo = partida.responder(socket.id, rondaId, opcion);
    if (rechazo) socket.emit('error', { mensaje: rechazo });
  });

  // El anfitrión puede reiniciar la partida desde el nivel 1 en cualquier momento.
  on('reiniciar', () => {
    if (!partida || !sala.esAnfitrion(socket.id)) return;
    console.log(`[partida] ${socket.data.usuario} reinició la partida`);
    terminarPartida();
    if (sala.puedeIniciar) comenzarPartida();
  });

  socket.on('disconnect', (motivo) => {
    cerrarSesion(socket, false); // conserva el token para poder reconectarse
    intentosFallidos.delete(socket.id);
    console.log(`[-] Cliente desconectado: ${socket.id} (${motivo}) (total: ${totalConectados()})`);
    io.emit('conectados', { total: totalConectados() });
  });
});

/** Devuelve las direcciones IPv4 de la red local para mostrarlas al arrancar. */
function ipsLocales() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

// Errores al arrancar (por ejemplo, el puerto ya está ocupado).
servidorHttp.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n  El puerto ${PUERTO} ya está en uso. ¿Hay otro servidor abierto?`);
    console.error('  Ciérralo o usa otro puerto, por ejemplo:  PORT=3001 npm start\n');
  } else {
    console.error('No se pudo iniciar el servidor:', err);
  }
  process.exit(1);
});

// Una promesa rechazada que nadie atendió no debe tumbar el servidor a media partida.
process.on('unhandledRejection', (err) => console.error('[error] promesa no atendida:', err));

// Escuchamos en 0.0.0.0 para aceptar conexiones de otras computadoras de la LAN.
servidorHttp.listen(PUERTO, '0.0.0.0', () => {
  console.log('==============================================');
  console.log('  Duelo Numérico — servidor en ejecución');
  console.log('==============================================');
  console.log(`  En esta computadora: http://localhost:${PUERTO}`);
  for (const ip of ipsLocales()) {
    console.log(`  Desde la red local:  http://${ip}:${PUERTO}`);
  }
  console.log('==============================================');
});
