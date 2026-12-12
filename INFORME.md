# Información para el reporte — Duelo Numérico

Este archivo reúne todo lo que pide el PDF del proyecto para el reporte, en el mismo orden:

1. Portada.
2. Descripción general de la solución.
3. Descripción del código, con al menos 7 imágenes.
4. Fragmento de código de comunicaciones.
5. Conclusiones.

Copia y adapta lo que necesites. Las partes entre [corchetes] las tienen que llenar ustedes.

---

## 1. Portada

- **Universidad:** Universidad Tecnológica de la Mixteca
- **Instituto:** Instituto de Computación
- **Materia:** Redes de Computadoras II
- **Profesora:** Mónica E. García García
- **Proyecto:** Proyecto Ordinario — Juego multiusuario
- **Nombre del juego:** Duelo Numérico (versión 1.0.0)
- **Grupo:** [702-A o 702-B]
- **Integrantes:**
  - Hermes Aguilar
  - Guadalupe Herrera
  - Joel Geovany
  - [4.º integrante: el PDF pide equipos de 4]
- **Fecha de entrega:** 15 de diciembre de 2026

---

## 2. Descripción general de la solución

### 2.1 ¿Qué es Duelo Numérico?

Duelo Numérico es un juego educativo de matemáticas para niños de 10 a 15 años. Es multijugador y competitivo: de 2 a 4 jugadores, cada uno en su propia computadora, se conectan a un mismo servidor por la red local. Ahí responden al mismo tiempo las mismas preguntas de matemáticas.

En cada ronda aparece una operación con 4 opciones de respuesta y 15 segundos para contestar. Gana más puntos quien responde bien y rápido. Al final de cada ronda se muestran los puntos de todos y mensajes de ánimo. Al terminar el último nivel se muestra un podio con el ganador.

El juego corre en el navegador web, así que no hay que instalar nada en las computadoras de los jugadores. Basta con abrir la dirección del servidor, por ejemplo `http://192.168.1.191:3000`.

### 2.2 Modalidad y reglas

- **Modalidad:** multijugador competitivo, porque todos los jugadores son rivales.
- **Jugadores:** mínimo 2 y máximo 4 al mismo tiempo, cada uno en su propio equipo.
- **Niveles:** 3, con 5 rondas cada uno:

| Nivel | Tema | Ejemplo |
|---|---|---|
| 1 | Sumas y restas | 47 + 28 = ? |
| 2 | Multiplicación y división | 7 × 8 = ? / 56 ÷ 7 = ? |
| 3 | Encuentra el número (ecuaciones sencillas) | x + 12 = 20 |

- **Puntuación:**
  - Respuesta correcta: 100 puntos.
  - Bono de velocidad: de +50 (si contestas al instante) a +0 (si contestas al final del tiempo).
  - Bono por ser el primero en acertar: +25.
  - Respuesta incorrecta o sin responder: 0 puntos. **Nunca se restan puntos.**
- **Retroalimentación positiva:** después de cada ronda, cada jugador recibe un mensaje de ánimo:
  - Si acierta: "¡Excelente! ★", "¡Rapidísimo! Fuiste el primero ⚡".
  - Si falla: "¡Casi! La próxima es tuya", "¡Buen intento! Sigue practicando".
  - Si se le acaba el tiempo: "¡Ánimo! Intenta la siguiente".
- **Opciones de respuesta:** las incorrectas son errores típicos, como equivocarse por uno, por diez o confundir la operación. Así no se puede adivinar la correcta a simple vista.

### 2.3 Flujo del juego

1. **Pantalla inicial.** Muestra el nombre del juego y tres botones: Iniciar, Instrucciones y Acerca de.
2. **Registro / inicio de sesión.** La primera vez el jugador crea su cuenta con usuario y contraseña. Las siguientes veces solo inicia sesión.
3. **Sala de espera (lobby).** Muestra los jugadores conectados (de 2 a 4) con la latencia de cada uno. El primero en entrar es el anfitrión y es quien inicia la partida.
4. **Partida.**
   - Se presenta el nivel con una cuenta regresiva.
   - En cada ronda aparecen la pregunta y 4 opciones de colores, que se pueden contestar con el ratón o con las teclas 1 a 4.
   - Una barra de tiempo, sincronizada en todas las pantallas, marca los segundos restantes.
   - El encabezado muestra siempre el nivel actual ("Nivel 2 de 3"), la ronda y los puntos propios.
5. **Resultados de la ronda.** Se marca la respuesta correcta, se muestra una tabla con lo que eligió cada jugador, su tiempo, los puntos ganados y su mensaje de ánimo, y el marcador acumulado.
6. **Fin de nivel.** Se muestra el marcador y el mensaje "¡Nivel N completado!".
7. **Fin del juego.** Se muestra un trofeo, un podio con medallas y el ganador. Desde ahí se puede volver a la sala para jugar de nuevo.
8. **Reiniciar.** Durante la partida, el anfitrión puede reiniciarla desde el nivel 1 con el botón "Reiniciar".

### 2.4 Cumplimiento de los requisitos del proyecto

| Requisito del PDF | Cómo se cumple |
|---|---|
| Modelo cliente-servidor con sockets | Servidor en Node.js con Socket.IO (WebSockets sobre TCP). Los navegadores son los clientes. |
| 2 a 4 jugadores simultáneos, cada uno en su equipo | La sala acepta de 2 a 4 jugadores. Se conectan por la red local a la IP del servidor. |
| Pantalla inicial con nombre, instrucciones e iniciar | Página de portada con el logo, el nombre y los botones Iniciar, Instrucciones y Acerca de. |
| Registro y autenticación | Registro con usuario y contraseña. Las contraseñas se guardan cifradas con bcrypt. |
| Volver a iniciar y mostrar el nivel | Botón "Reiniciar" del anfitrión. El encabezado muestra "Nivel X de 3". También se puede volver a la sala al final. |
| Al menos 2 niveles | 3 niveles de dificultad creciente. |
| Puntos al final de cada ronda | Tabla de resultados después de cada pregunta y marcador acumulado. |
| Mensajes de retroalimentación positivos | Mensajes de ánimo para cada jugador en cada ronda. Nunca se restan puntos. |
| Interfaz gráfica no básica | Colores, degradados, animaciones, opciones de colores, barra de tiempo, podio con medallas y trofeo. |
| Instrucciones y Acerca de | Ventanas con las reglas y con el nombre, la versión y los creadores. |

### 2.5 Elementos técnicos considerados

Estos son los elementos técnicos que menciona el PDF y cómo los resolvimos.

**Arquitectura simple.**
- Un solo proceso de Node.js atiende a todos los jugadores con su ciclo de eventos (event loop). No hace falta crear un hilo por jugador.
- El mismo servidor entrega las páginas por HTTP y mantiene las conexiones de Socket.IO en el mismo puerto (3000).

**Lenguaje y bibliotecas.**
- Servidor: JavaScript con Node.js 22, Express 5 (para servir las páginas) y Socket.IO 4.8 (para la comunicación en tiempo real).
- Contraseñas: bcryptjs.
- Cliente: HTML, CSS y JavaScript sin frameworks.

**Protocolo de comunicación.**
- La comunicación usa WebSockets sobre TCP, por medio de Socket.IO.
- Los mensajes son eventos con nombre y datos en formato JSON. La lista completa está en la sección 4.3.

**Servidor autoritativo.**
- El servidor genera las preguntas, mide los tiempos con su propio reloj y calcula los puntos.
- El cliente solo envía la opción elegida.
- La respuesta correcta no se envía hasta que termina la ronda, así nadie puede hacer trampa viendo el tráfico de red.

**Administración de la latencia.**
- Cada 5 segundos el cliente mide el tiempo de ida y vuelta (RTT) de sus mensajes con el servidor. La latencia de cada jugador se ve en la sala de espera.
- Al calcular el tiempo de respuesta, el servidor descuenta la mitad del RTT de cada jugador (máximo 150 ms). Así, un jugador con la red más lenta no queda en desventaja.
- Una respuesta que llega hasta 300 ms tarde por culpa de la red todavía se acepta.

**Sincronización entre clientes.**
- El cliente estima la diferencia entre su reloj y el del servidor.
- El servidor manda la hora exacta en la que termina cada ronda (`terminaEn`). Cada cliente dibuja la cuenta regresiva contra la hora del servidor, así el tiempo se acaba al mismo instante en todas las pantallas.
- Los eventos de la partida se mandan a todos los jugadores a la vez con un "room" de Socket.IO.

**Seguridad.**
- Las contraseñas se guardan con bcrypt, nunca en texto plano.
- El mensaje de error es el mismo si el usuario no existe o si la contraseña es incorrecta, para no revelar qué cuentas existen.
- Después de 5 intentos fallidos de inicio de sesión hay que esperar 30 segundos.
- Una misma cuenta no puede entrar desde dos computadoras a la vez.
- El servidor vuelve a validar todo lo que recibe.

**Tolerancia a fallos de red.**
- Si se cae la conexión de un jugador (Wi-Fi o recarga de página), Socket.IO se reconecta solo. Con un token de sesión, el jugador vuelve a la partida con sus puntos sin escribir la contraseña.
- Si quedan menos de 2 jugadores, el servidor espera 20 segundos a que regrese alguien antes de detener la partida.
- Si un cliente manda datos inválidos, el error se registra y el servidor sigue funcionando para los demás.

**Escalamiento y optimización.**
- Solo se envían eventos pequeños cuando algo cambia; no hay envíos continuos.
- En las pruebas, el servidor aceptó 60 conexiones simultáneas en 254 ms, con un RTT promedio de 7 ms.

**Accesibilidad.**
- Se puede contestar con las teclas 1, 2, 3 y 4.
- Letras grandes, buen contraste y bordes visibles al navegar con el teclado.
- Si el sistema pide reducir el movimiento, se respetan esa preferencia y se quitan las animaciones.
- La interfaz se adapta a pantallas pequeñas.

**Sesiones de juego.**
- Las partidas son cortas: 15 rondas, alrededor de 5 a 6 minutos.

### 2.6 Arquitectura (para un diagrama)

```
 Computadora del jugador 1           Computadora servidor
 ┌───────────────────────┐          ┌──────────────────────────────────┐
 │ Navegador             │          │ Node.js (un solo proceso)        │
 │  juego.html           │◄────────►│  Express  → entrega public/      │
 │  cliente.js           │ WebSocket│  Socket.IO → eventos del juego   │
 └───────────────────────┘ (TCP,    │   ├─ auth.js    registro/login   │
 Jugador 2, 3, 4 (igual) ◄──puerto  │   ├─ sala.js    lobby (2–4)      │
                            3000)   │   ├─ juego.js   rondas y puntos  │
                                    │   └─ preguntas.js generador      │
                                    │  data/usuarios.json (bcrypt)     │
                                    └──────────────────────────────────┘
                 Todos conectados a la misma red local (LAN / Wi-Fi)
```

---

## 3. Descripción general del código

### 3.1 Estructura del proyecto

```
Redes-juego/
├── package.json           Dependencias y comandos (npm start, npm test)
├── server/                SERVIDOR
│   ├── index.js           Red: HTTP + Socket.IO, sesiones, sala, eventos
│   ├── auth.js            Registro y autenticación (bcrypt + usuarios.json)
│   ├── sala.js            Sala de espera: 2–4 jugadores, anfitrión, latencias
│   ├── juego.js           Partida: niveles, rondas, tiempos y puntos
│   └── preguntas.js       Generador de preguntas por nivel
├── public/                CLIENTE (lo que abre el navegador)
│   ├── index.html         Pantalla inicial
│   ├── juego.html         Acceso, sala, partida y pantalla final
│   ├── css/estilos.css    Diseño visual y animaciones
│   ├── js/comun.js        Ventanas de Instrucciones y Acerca de
│   ├── js/cliente.js      Conexión con el servidor y lógica de pantallas
│   └── img/               Ícono y trofeo (SVG)
├── pruebas/               Pruebas automáticas (63 pruebas)
└── data/usuarios.json     Se crea solo al registrar el primer usuario
```

El proyecto tiene unas 2,500 líneas de código.

### 3.2 Descripción de cada módulo

- **server/index.js — servidor de red.**
  - Crea el servidor HTTP con Express y le conecta Socket.IO.
  - Escucha en `0.0.0.0:3000` para aceptar conexiones de otras computadoras de la LAN, y al arrancar imprime las IP de la red local.
  - Recibe los eventos de cada cliente: registro, login, reconexión, iniciar partida, respuesta y reiniciar.
  - Controla las sesiones, para que una cuenta no esté en dos computadoras a la vez.
  - Agrupa a los jugadores en un "room" de Socket.IO para enviarles mensajes a todos a la vez.
  - Mide la latencia y maneja las desconexiones.
- **server/auth.js — autenticación.**
  - Valida el usuario (3 a 15 letras o números) y la contraseña (4 a 30 caracteres).
  - Guarda el hash bcrypt de la contraseña en `data/usuarios.json`. La escritura es atómica: primero escribe un archivo temporal y luego lo renombra.
  - No distingue mayúsculas en el nombre de usuario: "Ana" y "ana" son la misma cuenta.
- **server/sala.js — sala de espera.**
  - Lleva la lista de jugadores (máximo 4), el anfitrión y la latencia de cada uno.
  - Si el anfitrión sale, otro jugador toma su lugar.
  - Rechaza la entrada si la sala está llena o si hay una partida en curso.
- **server/juego.js — lógica de la partida (clase `Partida`).**
  - Avanza por niveles y rondas con temporizadores.
  - Envía cada pregunta a todos sin la respuesta correcta.
  - Recibe las respuestas y mide el tiempo con el reloj del servidor, compensando la latencia.
  - Calcula los puntos y elige los mensajes de ánimo.
  - Envía los resultados, el fin de nivel y el ganador.
  - Permite que un jugador desconectado vuelva con sus puntos.
- **server/preguntas.js — generador de preguntas.**
  - Crea preguntas al azar para cada nivel, con 4 opciones únicas y no negativas.
- **public/js/cliente.js — cliente.**
  - Se conecta al servidor y mide la latencia y el desfase de reloj.
  - Envía el registro, el login y las respuestas.
  - Recibe los eventos y dibuja cada pantalla: sala, pregunta, cuenta regresiva, resultados, fin de nivel y podio.
  - Guarda el token de sesión para reconectarse si se cae la red.
- **public/js/comun.js.** Datos del juego (nombre, versión, creadores) y las ventanas de Instrucciones y Acerca de.
- **pruebas/.** 63 pruebas automáticas con clientes de Socket.IO simulados. Cubren registro, login, sala, partida completa, compensación de latencia, reconexión, mensajes inválidos y 60 conexiones simultáneas. Se ejecutan con `npm test`.

### 3.3 Imágenes sugeridas (mínimo 7)

Sugerencia de orden y pie de figura para sus capturas:

| # | Captura | Pie de figura sugerido |
|---|---|---|
| 1 | Terminal con `npm start` mostrando las IP | Servidor en ejecución mostrando la dirección para la red local. |
| 2 | Pantalla inicial | Pantalla inicial con el nombre del juego y los botones Iniciar, Instrucciones y Acerca de. |
| 3 | Ventana de Instrucciones | Instrucciones del juego: niveles, reglas y puntuación. |
| 4 | Ventana Acerca de | Acerca de: nombre, versión y creadores. |
| 5 | Registro / inicio de sesión | Registro de un jugador nuevo y autenticación. |
| 6 | Sala de espera con 2–4 jugadores | Sala de espera con los jugadores conectados, su latencia y el anfitrión. |
| 7 | Presentación de un nivel | Inicio del nivel con cuenta regresiva sincronizada. |
| 8 | Pregunta con las 4 opciones y la barra de tiempo | Ronda en juego: pregunta, opciones y tiempo restante. El encabezado muestra el nivel. |
| 9 | Resultados de la ronda | Puntos obtenidos por cada jugador y mensajes de retroalimentación positiva. |
| 10 | Fin de nivel | Marcador al completar un nivel. |
| 11 | Pantalla final con podio | Fin del juego: podio, ganador y opción de volver a jugar. |
| 12 | Varias computadoras jugando (foto) | Partida con jugadores en computadoras distintas de la misma red. |

---

## 4. Fragmento de código de comunicaciones (trabajo en red)

Estos son los fragmentos más representativos. Si solo ponen uno, usen el **4.1**. El 4.2 y el 4.4 explican bien la sincronización y la latencia.

### 4.1 Servidor: creación del servidor y escucha en la red (`server/index.js`)

```javascript
const http = require('node:http');
const express = require('express');
const { Server } = require('socket.io');

const PUERTO = Number(process.env.PORT) || 3000;

const app = express();
app.use(express.static(path.join(__dirname, '..', 'public')));

// Un solo servidor HTTP atiende las páginas y la conexión de Socket.IO.
const servidorHttp = http.createServer(app);
const io = new Server(servidorHttp);

io.on('connection', (socket) => {
  const origen = socket.handshake.address;
  console.log(`[+] Cliente conectado: ${socket.id} desde ${origen}`);

  // Avisamos a todos cuántos clientes hay conectados.
  io.emit('conectados', { total: totalConectados() });

  // Respuesta a una pregunta. Solo se manda la opción elegida; el servidor
  // decide si es correcta y cuánto tardó, con su propio reloj.
  on('respuesta', (datos) => {
    if (!partida || !sala.tiene(socket.id)) return;
    const { rondaId, opcion } = datos || {};
    const rechazo = partida.responder(socket.id, rondaId, opcion);
    if (rechazo) socket.emit('error', { mensaje: rechazo });
  });

  socket.on('disconnect', (motivo) => {
    cerrarSesion(socket, false); // conserva el token para poder reconectarse
    io.emit('conectados', { total: totalConectados() });
  });
});

// Escuchamos en 0.0.0.0 para aceptar conexiones de otras computadoras de la LAN.
servidorHttp.listen(PUERTO, '0.0.0.0', () => {
  console.log(`  En esta computadora: http://localhost:${PUERTO}`);
  for (const ip of ipsLocales()) {
    console.log(`  Desde la red local:  http://${ip}:${PUERTO}`);
  }
});
```

**Explicación:**
- `http.createServer` crea un servidor TCP/HTTP en el puerto 3000.
- `new Server(servidorHttp)` agrega Socket.IO sobre ese mismo servidor. Cuando un navegador se conecta, la conexión HTTP se convierte en un WebSocket persistente y se dispara el evento `connection`, que entrega un objeto `socket` para ese cliente.
- Con `socket.on(evento)` el servidor recibe mensajes de ese cliente, con `socket.emit` le responde solo a él, y con `io.emit` envía a todos.
- Escuchar en `0.0.0.0` permite conexiones desde cualquier interfaz de red, no solo desde la misma máquina.

### 4.2 Servidor: medición de latencia y sincronización de reloj (`server/index.js`)

```javascript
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
```

### 4.3 Cliente: conexión y medición del RTT (`public/js/cliente.js`)

```javascript
/**
 * io() abre una conexión Socket.IO con el mismo servidor que entregó la página,
 * así funciona igual en localhost que desde otra computadora de la LAN.
 */
const socket = io();

let desfaseReloj = 0;   // horaServidor ≈ Date.now() + desfaseReloj
let ultimoRtt = null;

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

// Enviar una respuesta: solo la opción y el número de ronda.
function enviarRespuesta(indice) {
  socket.emit('respuesta', { rondaId: rondaActual.rondaId, opcion: indice });
}
```

**Explicación del cálculo:**
- RTT = hora en que llegó la respuesta − hora en que se envió.
- Suponemos que la ida y la vuelta tardan lo mismo. Entonces el servidor leyó su reloj a la mitad del recorrido, y el desfase es `horaServidor − (enviado + RTT/2)`.
- Con ese desfase, cada cliente convierte su hora local en la hora del servidor: `Date.now() + desfaseReloj`. Así dibuja la cuenta regresiva hasta `terminaEn` y todos ven terminar el tiempo al mismo instante.

### 4.4 Servidor: envío de la pregunta a todos y compensación de latencia (`server/juego.js`)

```javascript
nuevaPregunta() {
  this.pregunta = generarPregunta(this.nivel);
  this.inicioRonda = Date.now();
  this.aceptandoRespuestas = true;

  // Se envía a todos al mismo tiempo. horaServidor y terminaEn permiten que cada
  // cliente dibuje la misma cuenta regresiva aunque su reloj esté desfasado.
  this.emitir('nuevaPregunta', {
    rondaId: this.rondaId,
    texto: this.pregunta.texto,
    opciones: this.pregunta.opciones, // ¡sin el índice de la correcta!
    tiempoLimite: this.config.tiempoRondaMs,
    horaServidor: this.inicioRonda,
    terminaEn: this.inicioRonda + this.config.tiempoRondaMs,
  });
  this.despues(this.config.tiempoRondaMs + this.config.toleranciaMs, () => this.cerrarRonda());
}

responder(id, rondaId, opcion) {
  const recibido = Date.now();
  // ... validaciones: jugador activo, ronda actual, una sola respuesta, opción válida ...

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
```

En `server/index.js`, `emitir` envía a todos los jugadores de la sala con un room de Socket.IO:

```javascript
emitir: (evento, datos) => io.to(ROOM_SALA).emit(evento, datos),
```

### 4.5 Protocolo de mensajes (tabla para el reporte)

**Cliente → servidor**

| Evento | Datos | Para qué |
|---|---|---|
| `registro` | usuario, password | Crear una cuenta |
| `login` | usuario, password | Iniciar sesión |
| `reanudar` | token | Volver a entrar tras perder la conexión |
| `cerrarSesion` | — | Salir |
| `sincronizarReloj` | horaCliente, ultimoRtt | Medir la latencia y el desfase de reloj |
| `iniciarPartida` | — | El anfitrión comienza el juego |
| `respuesta` | rondaId, opcion | Enviar la opción elegida |
| `reiniciar` | — | El anfitrión reinicia la partida |

**Servidor → cliente(s)**

| Evento | Datos principales | Para qué |
|---|---|---|
| `registroResultado` / `loginResultado` | ok, mensaje, token | Resultado del registro o del acceso |
| `conectados` | total | Número de clientes conectados |
| `lobby` | jugadores, anfitrión, latencias | Estado de la sala de espera |
| `partidaIniciada` | jugadores | Comienza la partida |
| `prepararNivel` | nivel, nombre, empiezaEn | Presentación del nivel |
| `nuevaPregunta` | texto, opciones, terminaEn | Pregunta de la ronda (sin la respuesta) |
| `respuestaRecibida` | usuario, respondieron, total | Quién ya contestó |
| `finRonda` | correcta, resultados, marcador | Resultados y puntos de la ronda |
| `finNivel` | marcador, mensaje | Nivel completado |
| `finJuego` | marcador, ganadores, mensaje | Fin del juego y ganador |
| `error` | mensaje | Avisos al jugador |

**Secuencia de una ronda:**
1. Servidor → todos: `nuevaPregunta`.
2. Cada cliente → servidor: `respuesta`.
3. Servidor → todos: `respuestaRecibida`, una vez por cada respuesta.
4. Cuando todos responden o se acaba el tiempo, servidor → todos: `finRonda`.
5. A los 5 s sigue la siguiente `nuevaPregunta`, o `finNivel` / `finJuego` si era la última ronda.

---

## 5. Conclusiones (borrador para adaptar)

> Con el desarrollo de Duelo Numérico integramos los conocimientos de Redes de Computadoras II en una aplicación multiusuario real. Implementamos el modelo cliente-servidor sobre sockets: un servidor central en Node.js mantiene una conexión persistente (WebSocket sobre TCP) con cada jugador, y la comunicación se organiza como un protocolo de eventos con nombre y datos en JSON.
>
> El mayor reto fue que la competencia fuera justa aunque cada computadora tenga una latencia distinta y su propio reloj. Lo resolvimos con un servidor autoritativo que mide los tiempos con su reloj, la medición periódica del RTT, la compensación de la mitad de la latencia de cada jugador y la sincronización de la cuenta regresiva con la hora del servidor. Así, todos los jugadores ven terminar el tiempo al mismo instante.
>
> También aprendimos a manejar situaciones normales en una red real: desconexiones, recarga de página, mensajes inválidos o duplicados y varios clientes al mismo tiempo. Para eso usamos tokens de sesión para reconectarse, un periodo de espera antes de detener la partida y la validación de todo lo que llega al servidor. En seguridad, protegimos las contraseñas con bcrypt y limitamos los intentos de inicio de sesión.
>
> Por último, el proyecto nos mostró la importancia de pensar en el usuario final, que en este caso son niños de 10 a 15 años: una interfaz atractiva, instrucciones claras y mensajes de ánimo hacen que practicar matemáticas sea divertido. Como mejoras futuras podríamos agregar más niveles y temas, varias salas simultáneas y un historial de puntuaciones.

[Cada integrante puede agregar una conclusión personal de 2 o 3 líneas, si la profesora la pide.]

---

## Datos técnicos de referencia

- **Lenguaje:** JavaScript (Node.js v22).
- **Bibliotecas:** Express 5.3, Socket.IO 4.8, bcryptjs 3.0.
- **Puerto:** 3000 (TCP).
- **Protocolos:** HTTP para cargar la página y WebSocket (Socket.IO) para el juego, ambos sobre TCP/IP.
- **Pruebas medidas:**
  - Con 120 ms de retraso simulado en uno de los jugadores, los dos tiempos medidos quedaron en 504 ms y 502 ms: la compensación iguala la diferencia.
  - 60 conexiones simultáneas en 254 ms, con un RTT promedio de 7 ms.
  - 117 mensajes inválidos sin ningún error del servidor.
- **Configuración de la partida:** 3 niveles × 5 rondas, 15 s por pregunta, 5 s de resultados y 4 s de cuenta regresiva por nivel.
- **Para ejecutar:** `npm install` y `npm start`. Los jugadores abren `http://<IP-del-servidor>:3000`.
