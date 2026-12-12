# Duelo Numérico — Documentación del juego

Juego educativo de matemáticas multijugador para niños y jóvenes de 10 a 15 años.
Proyecto ordinario de Redes de Computadoras II — Universidad Tecnológica de la Mixteca, diciembre de 2026.

---

## 1. Descripción general

| Aspecto | Descripción |
|---|---|
| Tipo de juego | Educativo de matemáticas, multijugador **competitivo por rondas** |
| Jugadores | De 2 a 4, cada uno en su propia computadora, conectados a la misma red local (LAN) |
| Arquitectura | Cliente-servidor. El servidor es **autoritativo**: genera las preguntas, mide los tiempos y calcula los puntos |
| Servidor | Node.js + Express (sirve las páginas) + Socket.IO (WebSockets sobre TCP) |
| Cliente | Navegador web: HTML + CSS + JavaScript, sin framework |
| Usuarios | Guardados en `data/usuarios.json`, con contraseñas cifradas con `bcryptjs` |

El cliente nunca calcula puntos ni decide si una respuesta es correcta: solo muestra lo que el servidor le envía. La respuesta correcta no viaja al cliente hasta que termina la ronda, así nadie puede hacer trampa.

---

## 2. Reglas del juego

1. Cada jugador **se registra** la primera vez (usuario y contraseña) y después **inicia sesión**.
2. Entra a la **sala de espera**. Cuando hay de 2 a 4 jugadores, el anfitrión (el primero que entró) presiona **Iniciar partida**. Si el anfitrión sale, el cargo pasa al siguiente jugador.
3. En cada **ronda** el servidor envía la misma pregunta a todos, con 4 opciones y una cuenta regresiva de 15 segundos. Se puede responder con el ratón o con las teclas 1 a 4.
4. Puntos por ronda:
   - Respuesta correcta: **100 puntos + bono de velocidad** (hasta 50 puntos, según el tiempo restante).
   - El **primero** que responde bien gana **25 puntos** extra.
   - Respuesta incorrecta o sin respuesta: 0 puntos. **Nunca se restan puntos.**
5. Al terminar cada ronda se muestra la **tabla de puntos** con un **mensaje positivo** para cada jugador ("¡Excelente!", "¡Muy rápido!", "¡Tú puedes, sigue así!").
6. **Niveles** (5 rondas cada uno):
   - Nivel 1: sumas y restas.
   - Nivel 2: multiplicación y división.
   - Nivel 3: encuentra el número (`x + 7 = 12`, `x − 4 = 9`, `3 × x = 21`).
7. Al final de cada nivel se muestra un resumen. Al final del juego se muestran los ganadores y un botón para **volver a jugar**, que reinicia desde el nivel 1. El anfitrión también puede reiniciar a media partida.
8. El nivel actual siempre está visible en pantalla.

Las opciones incorrectas se generan cerca del valor correcto, para que la pregunta exija hacer la operación y no solo adivinar.

---

## 3. Protocolo de comunicación (eventos de Socket.IO)

### Cliente → Servidor

| Evento | Datos | Qué hace |
|---|---|---|
| `registro` | `{usuario, password}` | Crea la cuenta |
| `login` | `{usuario, password}` | Autentica y une a la sala (se rechaza si la sala está llena o hay una partida en curso) |
| `reanudar` | `{token}` | Reconexión sin contraseña tras una caída de red o una recarga; regresa a la partida con sus puntos |
| `cerrarSesion` | — | Sale de la sala, libera la cuenta e invalida el token |
| `sincronizarReloj` | `(horaCliente, ultimoRtt, callback)` | Mide la latencia; el RTT se muestra en la sala de espera |
| `iniciarPartida` | — | Solo el anfitrión; se necesitan 2 jugadores o más |
| `respuesta` | `{rondaId, opcion}` | Respuesta del jugador (solo cuenta la primera; se descarta si es de una ronda anterior) |
| `reiniciar` | — | Solo el anfitrión: vuelve a empezar desde el nivel 1 |

### Servidor → Cliente(s)

| Evento | Datos | Qué hace |
|---|---|---|
| `registroResultado` | `{ok, mensaje, usuario}` | Respuesta al registro |
| `loginResultado` | `{ok, mensaje, usuario, token, reanudar}` | Respuesta a `login` o `reanudar`; el `token` es aleatorio (24 bytes) y dura 3 horas |
| `conectados` | `{total}` | Número de clientes conectados al servidor |
| `lobby` | `{jugadores[{id, usuario, latencia}], anfitrion, anfitrionId, estado, min, max}` | Lista actualizada de la sala |
| `partidaIniciada` | igual que `lobby` (+ `misPuntos` al reconectarse) | El anfitrión inició la partida, o un jugador regresó a ella |
| `prepararNivel` | `{nivel, totalNiveles, nombre, descripcion, rondas, empiezaEn}` | Presentación del nivel con cuenta regresiva |
| `nuevaPregunta` | `{rondaId, nivel, totalNiveles, ronda, rondas, texto, opciones[], tiempoLimite, horaServidor, terminaEn}` | Inicia la ronda (sin la respuesta correcta) |
| `respuestaRecibida` | `{usuario, respondieron, total}` | Avisa quién ya contestó (sin decir si acertó) |
| `finRonda` | `{rondaId, correcta, valorCorrecto, texto, resultados[], marcador[], siguiente, siguienteEn}` | Respuesta correcta, puntos de la ronda y mensajes |
| `finNivel` | `{nivel, nombre, marcador[], mensaje, siguienteEn}` | Resumen del nivel |
| `finJuego` | `{marcador[], ganadores[], mensaje}` | Resultado final; la sala vuelve a espera |
| `error` | `{mensaje}` | Errores que se muestran al usuario |

---

## 4. Latencia, sincronización y tolerancia a fallos

- **Tiempos medidos por el servidor:** el tiempo de cada respuesta se calcula con la hora en que el servidor la recibe, no con el reloj del cliente. Así todos compiten en igualdad de condiciones.
- **Cuenta regresiva sincronizada:** cada cliente estima la diferencia entre su reloj y el del servidor (con `horaServidor` y un ping), para que la cuenta regresiva se vea igual en todas las pantallas.
- **Fin de ronda:** la ronda termina cuando todos responden **o** cuando se acaba el tiempo, lo que ocurra primero.
- **Compensación de latencia:** al tiempo medido se le resta la mitad del RTT del jugador (máximo 150 ms), para no castigar a quien tiene peor conexión. Hay una tolerancia de 300 ms después del límite para las respuestas que ya venían en camino.
- **Reconexión:** si un jugador se desconecta, la partida sigue con los demás. Su navegador se reconecta solo con su token y conserva sus puntos; si regresa a media pregunta, recibe la misma pregunta con la misma hora de término.
- **Periodo de gracia:** si quedan menos de 2 jugadores, el servidor espera 20 segundos (`GRACIA_RECONEXION_MS`) antes de detener la partida.
- **Robustez:** cada manejador de eventos valida los datos recibidos; los mensajes mal formados se descartan sin detener el servidor (probado con 117 mensajes basura).
- **Seguridad de cuentas:** una cuenta solo puede tener una sesión activa, y tras 5 intentos fallidos de inicio de sesión se bloquea durante 30 segundos.

Los tiempos se pueden ajustar con variables de entorno: `RONDAS_POR_NIVEL`, `NIVELES`, `TIEMPO_RONDA_MS`, `PAUSA_RESULTADOS_MS`, `CUENTA_NIVEL_MS` y `GRACIA_RECONEXION_MS`.

---

## 5. Estructura del proyecto

```
Redes-juego/
├── package.json
├── server/
│   ├── index.js          # Express + Socket.IO: sesiones, tokens, sala y eventos; muestra la IP de la LAN
│   ├── auth.js           # Registro, inicio de sesión y cifrado de contraseñas
│   ├── sala.js           # Sala de espera: jugadores, anfitrión y estado
│   ├── juego.js          # Clase Partida: rondas, tiempos, puntos, niveles y reconexión
│   └── preguntas.js      # Generador de preguntas por nivel
├── public/
│   ├── index.html        # Pantalla inicial: Iniciar, Instrucciones y Acerca de
│   ├── juego.html        # Inicio de sesión/registro, sala, partida y resultados
│   ├── css/estilos.css
│   ├── img/              # Icono y trofeo en SVG
│   └── js/
│       ├── cliente.js    # Conexión, latencia y pantallas del juego
│       └── comun.js      # Ventanas de Instrucciones y Acerca de
├── pruebas/              # Pruebas automáticas con clientes Socket.IO reales (npm test)
└── data/usuarios.json    # Se crea automáticamente (no se sube al repositorio)
```

Las instrucciones de instalación y ejecución están en el [README](README.md).
