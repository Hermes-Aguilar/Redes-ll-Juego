/**
 * Cliente de Duelo Numérico.
 *
 * Organización:
 *  1. Conexión y medición de latencia (red)
 *  2. Registro e inicio de sesión
 *  3. Sala de espera (lobby)
 *  4. Partida (preguntas, resultados, niveles, fin del juego)
 *  5. Utilidades de interfaz
 */

const $ = (id) => document.getElementById(id);

// =====================================================================
// 1. Conexión y latencia
// =====================================================================

/**
 * io() abre una conexión Socket.IO con el mismo servidor que entregó la página,
 * así funciona igual en localhost que desde otra computadora de la LAN.
 */
const socket = io();

// Diferencia estimada (ms) entre el reloj del servidor y el de este cliente.
// horaServidor ≈ Date.now() + desfaseReloj
let desfaseReloj = 0;
// Última latencia medida (ms); se reporta al servidor para mostrarla en el lobby.
let ultimoRtt = null;
// Identificador de este cliente en el servidor (para marcar "tú" en la lista).
let miId = null;

// Token de sesión que da el servidor al iniciar sesión. Se guarda en
// sessionStorage (uno por pestaña) para reconectarse sin la contraseña si se
// cae la red o se recarga la página.
const CLAVE_TOKEN = 'duelo-numerico-token';
const tokenGuardado = () => sessionStorage.getItem(CLAVE_TOKEN);

socket.on('connect', () => {
  miId = socket.id;
  $('estado').textContent = 'conectado';
  $('estado').className = 'ok';
  medirLatencia();
  // Socket.IO se reconecta solo; nosotros recuperamos la sesión con el token.
  if (tokenGuardado()) {
    mostrarMensaje('Reconectando…');
    socket.emit('reanudar', { token: tokenGuardado() });
  }
});

socket.on('disconnect', (motivo) => {
  $('estado').textContent = 'desconectado (reintentando…)';
  $('estado').className = 'mal';
  // Nos quedamos en la misma pantalla; al volver la conexión se reanuda la sesión.
  if (motivo !== 'io client disconnect' && tokenGuardado() && $('pantalla-acceso').hidden) {
    mostrarAviso('Se perdió la conexión con el servidor. Reconectando…', 0);
  }
});

socket.on('conectados', ({ total }) => {
  $('total').textContent = total;
});

// Errores enviados por el servidor: en el login van bajo el formulario,
// en las demás pantallas como aviso flotante.
socket.on('error', ({ mensaje }) => {
  $('btn-enviar').disabled = false;
  if (!$('pantalla-acceso').hidden) mostrarMensaje(mensaje, 'mal');
  else mostrarAviso(mensaje);
});

/**
 * Mide el tiempo de ida y vuelta (RTT) y estima el desfase de reloj.
 * Suponemos que la ida y la vuelta tardan lo mismo, por eso el servidor
 * tomó su hora aproximadamente a la mitad del RTT.
 */
function medirLatencia() {
  const enviado = Date.now();
  socket.emit('sincronizarReloj', enviado, ultimoRtt, ({ horaServidor }) => {
    const recibido = Date.now();
    const rtt = recibido - enviado;
    ultimoRtt = rtt;
    desfaseReloj = horaServidor - (enviado + rtt / 2);
    $('latencia').textContent = `${rtt} ms`;
  });
}

// Repetimos la medición cada 5 s para seguir los cambios de la red.
setInterval(() => { if (socket.connected) medirLatencia(); }, 5000);

// =====================================================================
// 2. Registro e inicio de sesión
// =====================================================================

let modo = 'login'; // 'login' | 'registro'

function cambiarModo(nuevo) {
  modo = nuevo;
  const esRegistro = modo === 'registro';
  $('tab-login').classList.toggle('activa', !esRegistro);
  $('tab-registro').classList.toggle('activa', esRegistro);
  $('tab-login').setAttribute('aria-selected', String(!esRegistro));
  $('tab-registro').setAttribute('aria-selected', String(esRegistro));
  $('grupo-confirmar').hidden = !esRegistro;
  $('btn-enviar').textContent = esRegistro ? 'Crear cuenta' : 'Entrar';
  $('password').autocomplete = esRegistro ? 'new-password' : 'current-password';
  $('ayuda-acceso').textContent = esRegistro
    ? '¿Es tu primera vez? Elige un nombre de usuario y una contraseña.'
    : '¿Ya tienes cuenta? Escribe tu usuario y contraseña.';
  mostrarMensaje('');
}

$('tab-login').addEventListener('click', () => cambiarModo('login'));
$('tab-registro').addEventListener('click', () => cambiarModo('registro'));

$('form-acceso').addEventListener('submit', (evento) => {
  evento.preventDefault();
  const usuario = $('usuario').value.trim();
  const password = $('password').value;

  // Validación rápida en el cliente (el servidor vuelve a validar todo).
  if (!usuario || !password) {
    mostrarMensaje('Escribe tu usuario y tu contraseña.', 'mal');
    return;
  }
  if (modo === 'registro' && password !== $('confirmar').value) {
    mostrarMensaje('Las contraseñas no coinciden.', 'mal');
    return;
  }
  if (!socket.connected) {
    mostrarMensaje('Sin conexión con el servidor. Espera un momento…', 'mal');
    return;
  }

  $('btn-enviar').disabled = true;
  mostrarMensaje(modo === 'registro' ? 'Creando tu cuenta…' : 'Entrando…');
  socket.emit(modo, { usuario, password }); // evento 'login' o 'registro'
});

socket.on('registroResultado', ({ ok, mensaje, usuario }) => {
  $('btn-enviar').disabled = false;
  mostrarMensaje(mensaje, ok ? 'ok' : 'mal');
  if (ok) {
    // Cuenta creada: pasamos a "Iniciar sesión" con el usuario ya escrito.
    cambiarModo('login');
    mostrarMensaje(mensaje, 'ok');
    $('usuario').value = usuario;
    $('password').value = '';
    $('confirmar').value = '';
    $('password').focus();
  }
});

socket.on('loginResultado', ({ ok, mensaje, usuario, token, reanudar }) => {
  $('btn-enviar').disabled = false;
  if (!ok) {
    if (reanudar) {
      // No se pudo recuperar la sesión: volvemos al formulario.
      sessionStorage.removeItem(CLAVE_TOKEN);
      detenerTemporizadores();
      ocultarAviso();
      mostrarPantalla('pantalla-acceso');
    }
    mostrarMensaje(mensaje, 'mal');
    return;
  }
  sessionStorage.setItem(CLAVE_TOKEN, token);
  ocultarAviso();
  $('password').value = '';
  mostrarMensaje('');
  $('nombre-jugador').textContent = usuario;
  mostrarPantalla('pantalla-lobby');
  medirLatencia(); // para que la latencia aparezca pronto en el lobby
});

$('btn-salir').addEventListener('click', () => {
  sessionStorage.removeItem(CLAVE_TOKEN);
  socket.emit('cerrarSesion');
  mostrarPantalla('pantalla-acceso');
});

// =====================================================================
// 3. Sala de espera (lobby)
// =====================================================================

/**
 * El servidor envía 'lobby' cada vez que alguien entra, sale o cambia su
 * latencia. El cliente solo dibuja lo que recibe: el estado vive en el servidor.
 */
// Ids que ya estaban en la lista, para animar solo a los que acaban de entrar.
let idsAnteriores = new Set();

socket.on('lobby', (sala) => {
  salaActual = sala;
  // Si la partida se detuvo (quedaron muy pocos jugadores), regresamos a la sala.
  if (sala.estado === 'espera' && !$('pantalla-partida').hidden) {
    detenerTemporizadores();
    mostrarPantalla('pantalla-lobby');
  }

  const lista = $('lista-jugadores');
  lista.replaceChildren();
  for (let i = 0; i < sala.max; i++) {
    const jugador = sala.jugadores[i];
    const li = document.createElement('li');
    li.className = `lugar color-${i + 1}`;
    if (!jugador) {
      li.classList.add('vacio');
      li.textContent = 'Esperando jugador…';
    } else {
      if (!idsAnteriores.has(jugador.id)) li.classList.add('nuevo');
      const nombre = document.createElement('span');
      nombre.className = 'nombre';
      nombre.textContent = jugador.usuario; // textContent: evita inyectar HTML
      li.append(nombre);
      if (jugador.id === sala.anfitrionId) li.append(etiqueta('Anfitrión', 'anfitrion'));
      if (jugador.id === miId) li.append(etiqueta('Tú', 'tu'));
      li.append(etiqueta(jugador.latencia == null ? '… ms' : `${jugador.latencia} ms`, `ping ${calidadPing(jugador.latencia)}`));
    }
    lista.append(li);
  }

  idsAnteriores = new Set(sala.jugadores.map((j) => j.id));
  $('contador-jugadores').textContent = `(${sala.jugadores.length}/${sala.max} jugadores)`;

  const soyAnfitrion = sala.anfitrionId === miId;
  $('btn-reiniciar').hidden = !soyAnfitrion; // por si cambia el anfitrión a media partida
  const faltan = sala.min - sala.jugadores.length;
  $('btn-iniciar').hidden = !soyAnfitrion;
  $('btn-iniciar').disabled = faltan > 0;
  if (faltan > 0) {
    $('estado-lobby').textContent = `Falta${faltan > 1 ? 'n' : ''} ${faltan} jugador${faltan > 1 ? 'es' : ''} para empezar. ¡Invita a tus amigos!`;
  } else if (soyAnfitrion) {
    $('estado-lobby').textContent = '¡Ya pueden jugar! Presiona "Iniciar partida" cuando estén listos.';
  } else {
    $('estado-lobby').textContent = `Esperando a que ${sala.anfitrion} inicie la partida…`;
  }
});

$('btn-iniciar').addEventListener('click', () => socket.emit('iniciarPartida'));

socket.on('partidaIniciada', (sala) => {
  salaActual = sala;
  // misPuntos viene cuando regresamos a una partida tras perder la conexión.
  $('mis-puntos').textContent = sala.misPuntos ?? 0;
  $('btn-reiniciar').hidden = sala.anfitrionId !== miId;
  mostrarVista('vista-espera');
  mostrarPantalla('pantalla-partida');
});

function etiqueta(texto, clase) {
  const span = document.createElement('span');
  span.className = `etiqueta ${clase}`;
  span.textContent = texto;
  return span;
}

function calidadPing(ms) {
  if (ms == null) return '';
  if (ms < 50) return 'bueno';
  if (ms < 150) return 'regular';
  return 'malo';
}

// =====================================================================
// 4. Partida
// =====================================================================

let salaActual = null;
let rondaActual = null;       // datos de 'nuevaPregunta'
let miRespuesta = null;       // índice que elegí en esta ronda
let animacionReloj = null;    // requestAnimationFrame de la cuenta regresiva
let temporizadorVista = null; // cambio de vista programado

/** Hora actual según el reloj del SERVIDOR (corrigiendo el desfase medido). */
const horaServidor = () => Date.now() + desfaseReloj;

function detenerTemporizadores() {
  cancelAnimationFrame(animacionReloj);
  clearTimeout(temporizadorVista);
}

function mostrarVista(id) {
  document.querySelectorAll('.vista').forEach((v) => { v.hidden = v.id !== id; });
}

/**
 * Llama a alCambiar(msRestantes) en cada cuadro hasta llegar a la hora
 * `hastaServidor` (expresada en el reloj del servidor). Así todos los
 * jugadores ven terminar el tiempo al mismo instante.
 */
function cuentaRegresiva(hastaServidor, alCambiar) {
  cancelAnimationFrame(animacionReloj);
  const cuadro = () => {
    const restante = Math.max(0, hastaServidor - horaServidor());
    alCambiar(restante);
    if (restante > 0) animacionReloj = requestAnimationFrame(cuadro);
  };
  cuadro();
}

function actualizarCabecera(nivel, totalNiveles, ronda, rondas) {
  $('info-nivel').textContent = `Nivel ${nivel} de ${totalNiveles}`;
  $('info-ronda').textContent = ronda ? `Ronda ${ronda} de ${rondas}` : 'Preparando…';
}

function actualizarMisPuntos(marcador) {
  const yo = marcador.find((j) => j.id === miId);
  if (yo) $('mis-puntos').textContent = yo.puntos;
}

// ---- Presentación de nivel ----
socket.on('prepararNivel', (datos) => {
  detenerTemporizadores();
  mostrarPantalla('pantalla-partida');
  actualizarCabecera(datos.nivel, datos.totalNiveles, null, datos.rondas);
  $('nivel-numero').textContent = datos.nivel;
  $('nivel-nombre').textContent = datos.nombre;
  $('nivel-descripcion').textContent = datos.descripcion;
  mostrarVista('vista-nivel');
  cuentaRegresiva(datos.empiezaEn, (ms) => {
    $('nivel-cuenta').textContent = ms > 0 ? Math.ceil(ms / 1000) : '¡Ya!';
  });
});

// ---- Nueva pregunta ----
socket.on('nuevaPregunta', (datos) => {
  detenerTemporizadores();
  rondaActual = datos;
  miRespuesta = null;
  mostrarPantalla('pantalla-partida');
  actualizarCabecera(datos.nivel, datos.totalNiveles, datos.ronda, datos.rondas);

  $('pregunta-texto').textContent = `${datos.texto} = ?`;
  $('pregunta-estado').textContent = '¡Elige la respuesta correcta!';
  const contenedor = $('opciones');
  contenedor.replaceChildren();
  datos.opciones.forEach((valor, indice) => {
    const boton = document.createElement('button');
    boton.className = `opcion color-${indice + 1}`;
    boton.textContent = valor;
    boton.dataset.tecla = indice + 1;
    boton.setAttribute('aria-label', `Opción ${indice + 1}: ${valor}`);
    boton.addEventListener('click', () => enviarRespuesta(indice));
    contenedor.append(boton);
  });
  mostrarVista('vista-pregunta');

  cuentaRegresiva(datos.terminaEn, (ms) => {
    const fraccion = ms / datos.tiempoLimite;
    $('reloj-relleno').style.width = `${fraccion * 100}%`;
    $('reloj-relleno').className = fraccion < 0.25 ? 'urgente' : '';
    $('reloj-segundos').textContent = `${Math.ceil(ms / 1000)} s`;
    if (ms === 0 && miRespuesta === null) {
      bloquearOpciones();
      $('pregunta-estado').textContent = '¡Se acabó el tiempo! Veamos los resultados…';
    }
  });
});

function enviarRespuesta(indice) {
  if (miRespuesta !== null || !rondaActual) return;
  if ($('opciones').children[indice]?.disabled) return; // tiempo agotado
  miRespuesta = indice;
  // Solo mandamos la opción y el número de ronda; el servidor mide el tiempo.
  socket.emit('respuesta', { rondaId: rondaActual.rondaId, opcion: indice });
  bloquearOpciones();
  $('opciones').children[indice].classList.add('elegida');
  $('pregunta-estado').textContent = '¡Respuesta enviada! Esperando a los demás…';
}

// Accesibilidad: responder con las teclas 1 a 4 (o el teclado numérico).
document.addEventListener('keydown', (evento) => {
  if ($('vista-pregunta').hidden || $('pantalla-partida').hidden) return;
  if (document.querySelector('dialog[open]')) return;
  const indice = Number(evento.key) - 1;
  if (indice >= 0 && indice < 4 && rondaActual) enviarRespuesta(indice);
});

function bloquearOpciones() {
  for (const boton of $('opciones').children) boton.disabled = true;
}

socket.on('respuestaRecibida', ({ usuario, respondieron, total }) => {
  if (miRespuesta === null) {
    $('pregunta-estado').textContent = `${usuario} ya respondió (${respondieron}/${total}). ¡Apúrate!`;
  } else {
    $('pregunta-estado').textContent = `¡Respuesta enviada! Han respondido ${respondieron} de ${total}.`;
  }
});

// ---- Resultado de la ronda ----
socket.on('finRonda', (datos) => {
  detenerTemporizadores();
  if (!rondaActual || datos.rondaId !== rondaActual.rondaId) return; // mensaje viejo
  bloquearOpciones();

  // 1) Marcamos en los botones cuál era la correcta y si fallé.
  const botones = $('opciones').children;
  botones[datos.correcta]?.classList.add('correcta');
  if (miRespuesta !== null && miRespuesta !== datos.correcta) botones[miRespuesta]?.classList.add('incorrecta');

  // 2) Llenamos la vista de resultados.
  const mio = datos.resultados.find((r) => r.id === miId);
  $('resultado-mensaje').textContent = mio
    ? `${mio.mensaje}${mio.puntos ? `  +${mio.puntos} pts` : ''}`
    : '';
  $('resultado-mensaje').className = `mensaje-grande ${mio && mio.acerto ? 'ok' : ''}`;
  $('resultado-pregunta').textContent = datos.texto;
  $('resultado-correcta').textContent = datos.valorCorrecto;

  const totales = new Map(datos.marcador.map((j) => [j.id, j.puntos]));
  const filas = [...datos.resultados].sort((a, b) => (totales.get(b.id) ?? 0) - (totales.get(a.id) ?? 0));
  const tabla = $('resultado-tabla');
  tabla.replaceChildren();
  for (const r of filas) {
    const tr = document.createElement('tr');
    if (r.id === miId) tr.className = 'yo';
    const respuesta = r.opcion === null ? '—' : `${rondaActual.opciones[r.opcion]} ${r.acerto ? '✔' : '✘'}`;
    const tiempo = r.tiempoMs === null ? '—' : `${(r.tiempoMs / 1000).toFixed(1)} s`;
    const puntos = `+${r.puntos}${r.primero ? ' ⚡' : ''}`;
    for (const texto of [r.usuario, respuesta, tiempo, puntos, totales.get(r.id) ?? 0]) {
      const td = document.createElement('td');
      td.textContent = texto;
      tr.append(td);
    }
    tabla.append(tr);
  }
  actualizarMisPuntos(datos.marcador);

  // 3) Tras un momento para ver los colores, mostramos la tabla.
  temporizadorVista = setTimeout(() => {
    mostrarVista('vista-resultado');
    const texto = datos.siguiente === 'pregunta' ? 'Siguiente pregunta en' : 'Fin del nivel en';
    cuentaRegresiva(datos.siguienteEn, (ms) => {
      $('resultado-siguiente').textContent = `${texto} ${Math.ceil(ms / 1000)} s…`;
    });
  }, 1200);
});

// ---- Fin de nivel ----
socket.on('finNivel', (datos) => {
  detenerTemporizadores();
  $('fin-nivel-mensaje').textContent = datos.mensaje;
  llenarPodio($('fin-nivel-marcador'), datos.marcador);
  actualizarMisPuntos(datos.marcador);
  mostrarVista('vista-fin-nivel');
  cuentaRegresiva(datos.siguienteEn, (ms) => {
    $('fin-nivel-siguiente').textContent = `El siguiente nivel empieza en ${Math.ceil(ms / 1000)} s…`;
  });
});

// ---- Fin del juego ----
socket.on('finJuego', (datos) => {
  detenerTemporizadores();
  rondaActual = null;
  $('final-mensaje').textContent = datos.mensaje;
  llenarPodio($('final-marcador'), datos.marcador);
  mostrarPantalla('pantalla-final');
});

$('btn-volver-sala').addEventListener('click', () => mostrarPantalla('pantalla-lobby'));

$('btn-reiniciar').addEventListener('click', () => {
  if (confirm('¿Reiniciar la partida desde el nivel 1? Los puntos vuelven a 0.')) socket.emit('reiniciar');
});

function llenarPodio(lista, marcador) {
  lista.replaceChildren();
  marcador.forEach((j, i) => {
    const li = document.createElement('li');
    if (j.id === miId) li.classList.add('yo');
    // Medalla dibujada con CSS (oro, plata, bronce) en lugar de emojis.
    const medalla = document.createElement('span');
    medalla.className = `medalla puesto-${i + 1}`;
    medalla.textContent = i + 1;
    const nombre = document.createElement('span');
    nombre.className = 'podio-nombre';
    nombre.textContent = j.usuario;
    const puntos = document.createElement('span');
    puntos.className = 'podio-puntos';
    puntos.textContent = `${j.puntos} pts · ${j.aciertos} ${j.aciertos === 1 ? 'acierto' : 'aciertos'}`;
    li.append(medalla, nombre, puntos);
    lista.append(li);
  });
}

// =====================================================================
// 5. Utilidades de interfaz
// =====================================================================

function mostrarPantalla(id) {
  document.querySelectorAll('.pantalla').forEach((p) => { p.hidden = p.id !== id; });
}

let temporizadorAviso = null;
/** Aviso flotante; con duracion 0 se queda hasta que se llame ocultarAviso(). */
function mostrarAviso(texto, duracion = 4000) {
  $('aviso').textContent = texto;
  $('aviso').hidden = false;
  clearTimeout(temporizadorAviso);
  if (duracion) temporizadorAviso = setTimeout(ocultarAviso, duracion);
}

function ocultarAviso() {
  clearTimeout(temporizadorAviso);
  $('aviso').hidden = true;
}

function mostrarMensaje(texto, tipo = '') {
  $('mensaje-acceso').textContent = texto;
  $('mensaje-acceso').className = `mensaje ${tipo}`;
}
