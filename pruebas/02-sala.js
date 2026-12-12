// Pruebas del día 3: sala de espera, anfitrión, sala llena e inicio de partida.
const { io } = require('socket.io-client');
const url = process.env.URL;
const esperar = ms => new Promise(r => setTimeout(r, ms));
const conectar = () => new Promise(r => { const s = io(url, { forceNew: true }); s.ultimoLobby = null; s.on('lobby', l => s.ultimoLobby = l); s.on('connect', () => r(s)); });
const pedir = (s, ev, datos) => new Promise(r => { s.once(ev + 'Resultado', r); s.emit(ev, datos); });
const sigError = (s) => Promise.race([new Promise(r => s.once('error', r)), esperar(800).then(() => null)]);
let fallos = 0;
const check = (n, c, x) => { console.log((c ? 'OK  ' : 'FALLA ') + n + (x ? '  → ' + x : '')); if (!c) fallos++; };
(async () => {
  const nombres = ['Ana', 'Beto', 'Caro', 'Dani', 'Eli'];
  const s = {};
  for (const n of nombres) { s[n] = await conectar(); await pedir(s[n], 'registro', { usuario: n, password: 'clave' }); }
  let r = await pedir(s.Ana, 'login', { usuario: 'Ana', password: 'clave' }); await esperar(100);
  check('Ana entra y es anfitriona', r.ok && s.Ana.ultimoLobby.anfitrion === 'Ana');
  let e = sigError(s.Ana); s.Ana.emit('iniciarPartida'); e = await e;
  check('no se puede iniciar con 1 jugador', e && /al menos 2/.test(e.mensaje), e && e.mensaje);
  for (const n of ['Beto', 'Caro', 'Dani']) await pedir(s[n], 'login', { usuario: n, password: 'clave' });
  await esperar(150);
  check('los 4 ven la misma lista en orden', ['Ana','Beto','Caro','Dani'].every(n => s[n].ultimoLobby.jugadores.map(j => j.usuario).join() === 'Ana,Beto,Caro,Dani'));
  r = await pedir(s.Eli, 'login', { usuario: 'Eli', password: 'clave' });
  check('el 5º jugador es rechazado (sala llena)', !r.ok && /llena/.test(r.mensaje), r.mensaje);
  e = sigError(s.Beto); s.Beto.emit('iniciarPartida'); e = await e;
  check('un no-anfitrión no puede iniciar', e && /anfitrión/.test(e.mensaje), e && e.mensaje);
  s.Ana.emit('cerrarSesion'); await esperar(150);
  check('si sale el anfitrión, Beto toma su lugar', s.Caro.ultimoLobby.anfitrion === 'Beto' && s.Caro.ultimoLobby.jugadores.length === 3);
  r = await pedir(s.Eli, 'login', { usuario: 'Eli', password: 'clave' });
  check('ahora sí cabe Eli', r.ok);
  // latencia reportada
  await new Promise(res => s.Caro.emit('sincronizarReloj', Date.now(), 7, res)); await esperar(100);
  check('la latencia reportada aparece en el lobby', s.Dani.ultimoLobby.jugadores.find(j => j.usuario === 'Caro').latencia === 7);
  const inicio = Promise.all(['Beto','Caro','Dani','Eli'].map(n => new Promise(res => s[n].once('partidaIniciada', res))));
  s.Beto.emit('iniciarPartida');
  const todos = await Promise.race([inicio.then(() => true), esperar(1000).then(() => false)]);
  check('el anfitrión inicia y los 4 reciben partidaIniciada', todos);
  r = await pedir(s.Ana, 'login', { usuario: 'Ana', password: 'clave' });
  check('no se puede entrar a media partida', !r.ok && /en curso/.test(r.mensaje), r.mensaje);
  s.Caro.close(); s.Dani.close(); await esperar(100);
  const pocos = new Promise(res => s.Beto.on('error', x => { if (/pocos/.test(x.mensaje)) res(x); }));
  s.Eli.close();
  e = await Promise.race([pocos, esperar(1500).then(() => null)]); await esperar(100);
  check('si quedan <2 jugadores la partida se detiene (tras la espera)', e && s.Beto.ultimoLobby.estado === 'espera', e && e.mensaje);
  Object.values(s).forEach(x => x.close());
  console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
  process.exit(fallos ? 1 : 0);
})();
