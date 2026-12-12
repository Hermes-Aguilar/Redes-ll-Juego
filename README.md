# Duelo Numérico

Juego educativo de matemáticas **multijugador** (de 2 a 4 jugadores, de 10 a 15 años) con arquitectura **cliente-servidor**.
Proyecto ordinario de Redes de Computadoras II — Universidad Tecnológica de la Mixteca.

Todos los jugadores reciben la misma operación al mismo tiempo; gana más puntos quien responde bien y más rápido. Tiene 3 niveles: sumas y restas, multiplicación y división, y "encuentra el número".

- **Servidor:** Node.js + Express (páginas) + Socket.IO (WebSockets sobre TCP).
- **Cliente:** cualquier navegador moderno (Chrome, Firefox, Edge). No se instala nada en las computadoras de los jugadores.

---

## Guía rápida para el día de la revisión

### 1. Antes de clase (en la computadora que será el servidor)

1. Instalar **Node.js 18 o más nuevo**: <https://nodejs.org> (versión LTS). Comprobar con `node -v`.
2. Copiar la carpeta del proyecto (o `git clone`) y, dentro de ella, instalar dependencias **con internet**:
   ```bash
   npm install
   ```
3. Probar que todo funciona:
   ```bash
   npm test
   ```
   Debe terminar con `✔ Los 5 grupos de pruebas pasaron`.

### 2. En clase

1. Conectar **todas las computadoras a la misma red** (el mismo Wi-Fi o el mismo switch).
2. En la computadora servidor:
   ```bash
   npm start
   ```
   Se verá algo como:
   ```
     En esta computadora: http://localhost:3000
     Desde la red local:  http://192.168.1.191:3000
   ```
3. Cada jugador abre en **su** computadora la dirección `http://192.168.x.x:3000` que apareció en la consola.
4. Cada jugador se **registra** (la primera vez) o **inicia sesión**. El primero en entrar es el anfitrión y presiona **Iniciar partida**.

> Si la computadora servidor también va a jugar, puede abrir `http://localhost:3000`.

### 3. Si los demás no pueden conectarse

| Síntoma | Solución |
|---|---|
| La página no carga desde otra computadora | El **firewall** está bloqueando el puerto 3000. Ver abajo. |
| No aparece ninguna dirección "Desde la red local" | La computadora servidor no está conectada a la red. |
| Aparecen varias direcciones | Usar la que empieza igual que la IP de las demás computadoras (por ejemplo `192.168.…`). Las de `172.…` suelen ser de Docker o máquinas virtuales. |
| La red de la escuela no deja que las computadoras se vean entre sí (aislamiento de clientes) | Usar el hotspot de un celular o un router propio y conectar ahí todas las computadoras. |
| `El puerto 3000 ya está en uso` | Hay otro servidor abierto. Cerrarlo, o usar otro puerto: `PORT=3001 npm start` (en Windows: `set PORT=3001 && npm start`). |

**Abrir el puerto en el firewall:**

- **Windows:** la primera vez que se ejecuta `npm start` aparece un aviso de "Firewall de Windows"; marcar **Redes privadas** y aceptar. Si no apareció, en PowerShell como administrador:
  ```powershell
  New-NetFirewallRule -DisplayName "Duelo Numerico" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow
  ```
- **Linux (ufw):**
  ```bash
  sudo ufw allow 3000/tcp
  ```
- **macOS:** Preferencias del Sistema → Red → Firewall → permitir conexiones entrantes a `node`.

---

## Qué pasa si falla la red durante la partida

- Si un jugador pierde la conexión (se cae el Wi-Fi o recarga la página), su navegador **se reconecta solo** y regresa a la partida **con sus puntos**, gracias a un token de sesión.
- Mientras tanto, la partida sigue con los demás.
- Si quedan menos de 2 jugadores, el servidor **espera 20 segundos** a que alguien regrese antes de detener la partida.
- Si el servidor se reinicia, los jugadores deben volver a iniciar sesión (las cuentas sí se conservan en `data/usuarios.json`).

---

## Comandos

| Comando | Qué hace |
|---|---|
| `npm start` | Inicia el servidor en el puerto 3000 |
| `npm run dev` | Igual, pero se reinicia solo al guardar cambios |
| `npm test` | Corre todas las pruebas automáticas |

Variables de entorno (opcionales, útiles para practicar la demostración más rápido):

| Variable | Valor normal | Ejemplo para demo corta |
|---|---|---|
| `PORT` | 3000 | 3001 |
| `RONDAS_POR_NIVEL` | 5 | 2 |
| `NIVELES` | 3 | 2 |
| `TIEMPO_RONDA_MS` | 15000 | 10000 |
| `PAUSA_RESULTADOS_MS` | 5000 | 4000 |
| `GRACIA_RECONEXION_MS` | 20000 | 10000 |

Ejemplo (Linux/macOS): `RONDAS_POR_NIVEL=2 NIVELES=2 npm start`

---

## Estructura del proyecto

```
server/
  index.js       Red: Express + Socket.IO, sesiones, tokens, sala y eventos
  auth.js        Registro y login (contraseñas con bcrypt)
  sala.js        Sala de espera: jugadores, anfitrión, estado
  juego.js       Partida: rondas, tiempos, puntos, niveles, reconexión
  preguntas.js   Generador de preguntas por nivel
public/
  index.html     Pantalla inicial (Iniciar, Instrucciones, Acerca de)
  juego.html     Login/registro, sala, partida y final
  js/cliente.js  Cliente: conexión, latencia, pantallas del juego
  js/comun.js    Ventanas de Instrucciones y Acerca de (nombres del equipo)
  css/estilos.css
pruebas/         Pruebas automáticas con clientes Socket.IO reales (npm test)
data/            usuarios.json (se crea solo; no se sube a git)
```

Las reglas, el protocolo completo (todos los eventos y sus datos) y el manejo de la latencia están en [DOCUMENTACION.md](DOCUMENTACION.md).

## Créditos

Hermes Aguilar, Guadalupe Herrera y Joel Geovany — Grupo 702-A / 702-B, diciembre de 2026.
