// Pruebas del día 2: registro, inicio de sesión, sesión única y bloqueo por intentos.
const { io } = require('socket.io-client');
const url = process.env.URL;
const conectar = () => new Promise(r => { const s = io(url, { forceNew: true }); s.on('connect', () => r(s)); });
const pedir = (s, ev, datos) => new Promise(r => { s.once(ev + 'Resultado', r); s.emit(ev, datos); });
const errorDe = (s) => new Promise(r => s.once('error', r));
let fallos = 0;
const check = (nombre, cond, extra) => { console.log((cond ? 'OK  ' : 'FALLA ') + nombre + (extra ? '  → ' + extra : '')); if (!cond) fallos++; };
(async () => {
  const a = await conectar(), b = await conectar();
  let r;
  r = await pedir(a, 'registro', { usuario: 'ab', password: '1234' }); check('usuario corto rechazado', !r.ok, r.mensaje);
  r = await pedir(a, 'registro', { usuario: 'Ana 10', password: '1234' }); check('usuario con espacio rechazado', !r.ok);
  r = await pedir(a, 'registro', { usuario: 'Ana_10', password: '12' }); check('contraseña corta rechazada', !r.ok, r.mensaje);
  r = await pedir(a, 'registro', null); check('datos nulos no truenan', !r.ok);
  r = await pedir(a, 'registro', { usuario: 'Ana_10', password: 'gato123' }); check('registro válido', r.ok, r.mensaje);
  r = await pedir(b, 'registro', { usuario: 'ana_10', password: 'otra' }); check('duplicado (sin importar mayúsculas)', !r.ok, r.mensaje);
  // registro simultáneo del mismo nombre
  const [x, y] = await Promise.all([pedir(a, 'registro', { usuario: 'Luis', password: 'aaaa' }), pedir(b, 'registro', { usuario: 'luis', password: 'bbbb' })]);
  check('registro simultáneo: solo uno gana', x.ok !== y.ok);
  r = await pedir(b, 'login', { usuario: 'Ana_10', password: 'mal' }); check('contraseña incorrecta', !r.ok, r.mensaje);
  r = await pedir(b, 'login', { usuario: 'NoExiste', password: 'gato123' }); check('usuario inexistente, mismo mensaje', !r.ok && r.mensaje.startsWith('Usuario o contraseña'));
  r = await pedir(a, 'login', { usuario: 'ANA_10', password: 'gato123' }); check('login válido (mayúsculas distintas)', r.ok && r.usuario === 'Ana_10', r.mensaje);
  r = await pedir(b, 'login', { usuario: 'Ana_10', password: 'gato123' }); check('misma cuenta en otra compu rechazada', !r.ok, r.mensaje);
  a.close(); await new Promise(r => setTimeout(r, 200));
  r = await pedir(b, 'login', { usuario: 'Ana_10', password: 'gato123' }); check('al desconectarse se libera la sesión', r.ok);
  // bloqueo por intentos
  const c = await conectar();
  for (let i = 0; i < 5; i++) await pedir(c, 'login', { usuario: 'Ana_10', password: 'x' + i });
  const e = errorDe(c); c.emit('login', { usuario: 'Luis', password: 'aaaa' });
  const err = await Promise.race([e, new Promise(r => setTimeout(() => r(null), 1000))]);
  check('bloqueo tras 5 fallos', err && /Espera/.test(err.mensaje), err && err.mensaje);
  b.close(); c.close();
  console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
  process.exit(fallos ? 1 : 0);
})();
