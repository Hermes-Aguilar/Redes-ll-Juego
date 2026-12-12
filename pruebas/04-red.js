// Día 6: reconexión, periodo de gracia, compensación de latencia, datos basura y carga.
const { io } = require('socket.io-client');
const URL = process.env.URL;
const esperar = ms => new Promise(r => setTimeout(r, ms));
const conectar = (url = URL) => new Promise((r, rej) => { const s = io(url, { forceNew: true, reconnection: false }); s.on('connect', () => r(s)); s.on('connect_error', rej); });
const pedir = (s, ev, d) => new Promise(r => { s.once('loginResultado', r); s.once('registroResultado', r); s.emit(ev, d); });
const sig = (s, ev, ms = 4000) => Promise.race([new Promise(r => s.once(ev, r)), esperar(ms).then(() => null)]);
const errorCon = (s, re, ms) => Promise.race([new Promise(r => s.on('error', e => { if (re.test(e.mensaje)) r(e.mensaje); })), esperar(ms).then(() => null)]);
const resolver = (t) => { t = t.replace('−', '-').replace('×', '*').replace('÷', '/'); if (t.includes('x')) { const [l, r] = t.split('='); for (let x = 0; x < 500; x++) if (eval(l.replace('x', x)) == Number(r)) return x; } return eval(t); };
let fallos = 0;
const check = (n, c, x) => { console.log((c ? 'OK  ' : 'FALLA ') + n + (x !== undefined ? '  → ' + x : '')); if (!c) fallos++; };
async function entrar(nombre) {
  const s = await conectar();
  await pedir(s, 'registro', { usuario: nombre, password: 'clave' });
  const r = await pedir(s, 'login', { usuario: nombre, password: 'clave' });
  s.token = r.token;
  return s;
}
async function reanudar(token) {
  const s = await conectar();
  s.inicio = sig(s, 'partidaIniciada', 1500);
  s.r = await pedir(s, 'reanudar', { token });
  return s;
}

(async () => {
  // ---------------- 1. Token de sesión ----------------
  console.log('--- Token de sesión');
  let ana = await entrar('Ana6');
  check('el login entrega un token largo y aleatorio', typeof ana.token === 'string' && ana.token.length === 48);
  let r = (await reanudar('token-inventado')).r;
  check('un token inventado no sirve', !r.ok, r.mensaje);
  r = (await reanudar(ana.token)).r;
  check('con la sesión abierta en otra conexión, el token no la duplica', !r.ok && /otra computadora/.test(r.mensaje), r.mensaje);
  const tokenViejo = ana.token;
  ana.emit('cerrarSesion'); await esperar(100);
  r = (await reanudar(tokenViejo)).r;
  check('al cerrar sesión el token deja de servir', !r.ok, r.mensaje);
  ana.close();

  // ---------------- 2. Reconexión a media partida ----------------
  console.log('--- Reconexión a media partida');
  ana = await entrar('Ana6'); let beto = await entrar('Beto6'); let caro = await entrar('Caro6');
  ana.emit('iniciarPartida');
  let q = await sig(ana, 'nuevaPregunta');
  let ok = q.opciones.indexOf(resolver(q.texto));
  const fin1 = sig(ana, 'finRonda');
  for (const s of [ana, beto, caro]) s.emit('respuesta', { rondaId: q.rondaId, opcion: ok });
  let f = await fin1;
  const puntosBeto = f.marcador.find(j => j.usuario === 'Beto6').puntos;
  // Beto pierde la conexión (como si se cayera el Wi-Fi)
  const tokenBeto = beto.token;
  beto.close(); await esperar(150);
  // Caro intenta entrar con otra cuenta nueva: no se permite a media partida
  const intruso = await conectar(); await pedir(intruso, 'registro', { usuario: 'Dani6', password: 'clave' });
  r = await pedir(intruso, 'login', { usuario: 'Dani6', password: 'clave' });
  check('alguien nuevo no puede entrar a media partida', !r.ok && /en curso/.test(r.mensaje), r.mensaje);
  intruso.close();
  // Beto vuelve con su token
  const aviso = errorCon(ana, /regresó/, 1500);
  beto = await reanudar(tokenBeto);
  check('Beto regresa con su token', beto.r.ok, beto.r.mensaje);
  const ini = await beto.inicio;
  check('conserva sus puntos', ini && ini.misPuntos === puntosBeto, `${ini && ini.misPuntos} de ${puntosBeto}`);
  check('los demás reciben aviso de que regresó', !!(await aviso), await aviso);
  q = await sig(beto, 'nuevaPregunta');
  check('recibe la siguiente pregunta', !!q, q && q.texto);
  ok = q.opciones.indexOf(resolver(q.texto));
  const fin2 = sig(ana, 'finRonda');
  for (const s of [ana, beto, caro]) s.emit('respuesta', { rondaId: q.rondaId, opcion: ok });
  f = await fin2;
  const b2 = f.marcador.find(j => j.usuario === 'Beto6');
  check('sus nuevos puntos se suman a los anteriores', b2 && b2.puntos > puntosBeto && b2.aciertos === 2, b2 && `${b2.puntos} pts, ${b2.aciertos} aciertos`);
  // Reconexión a mitad de una pregunta: recibe la pregunta en curso con la misma hora de término
  q = await sig(ana, 'nuevaPregunta');
  const tokenCaro = caro.token; caro.close(); await esperar(100);
  caro = await conectar();
  const preguntaEnCurso = sig(caro, 'nuevaPregunta', 1000);
  await pedir(caro, 'reanudar', { token: tokenCaro });
  const qc = await preguntaEnCurso;
  check('quien regresa a media pregunta la recibe con la misma hora de término', qc && qc.rondaId === q.rondaId && qc.terminaEn === q.terminaEn);
  [ana, beto, caro].forEach(s => s.close());
  await esperar(300);

  // ---------------- 3. Periodo de gracia ----------------
  console.log('--- Periodo de gracia (2 jugadores)');
  ana = await entrar('Ana6'); beto = await entrar('Beto6');
  ana.emit('iniciarPartida'); await sig(ana, 'nuevaPregunta');
  let esperando = errorCon(ana, /Lo esperamos/, 1000);
  let detenida = errorCon(ana, /pocos/, 1500);
  let tb = beto.token; beto.close();
  check('al caerse uno, se avisa que se le espera', !!(await esperando), await esperando);
  await esperar(300);
  beto = await reanudar(tb);
  check('regresa dentro del tiempo y la partida NO se detiene', beto.r.ok && (await detenida) === null);
  esperando = errorCon(ana, /Lo esperamos/, 1000);
  detenida = errorCon(ana, /pocos/, 2500);
  beto.close();
  await esperando;
  check('si no regresa a tiempo, la partida se detiene', !!(await detenida), await detenida);
  ana.close(); await esperar(200);

  // ---------------- 4. Compensación de latencia ----------------
  console.log('--- Compensación de latencia');
  // Ana tiene una red "lenta": cada mensaje suyo tarda 120 ms en llegar (RTT 240 ms).
  ana = await entrar('Ana6'); beto = await entrar('Beto6');
  await new Promise(res => ana.emit('sincronizarReloj', Date.now(), 240, res));
  await new Promise(res => beto.emit('sincronizarReloj', Date.now(), 2, res));
  ana.emit('iniciarPartida');
  q = await sig(ana, 'nuevaPregunta');
  ok = q.opciones.indexOf(resolver(q.texto));
  const fin3 = sig(beto, 'finRonda');
  await esperar(500);
  // Los dos "hacen clic" al mismo tiempo; el de Ana llega 120 ms después.
  beto.emit('respuesta', { rondaId: q.rondaId, opcion: ok });
  setTimeout(() => ana.emit('respuesta', { rondaId: q.rondaId, opcion: ok }), 120);
  f = await fin3;
  const ta = f.resultados.find(x => x.usuario === 'Ana6').tiempoMs, tbeto = f.resultados.find(x => x.usuario === 'Beto6').tiempoMs;
  check('con compensación, el tiempo de Ana ≈ el de Beto (diferencia < 40 ms)', Math.abs(ta - tbeto) < 40, `Ana ${ta} ms, Beto ${tbeto} ms (sin compensar serían ~120 ms de diferencia)`);
  ana.emit('reiniciar'); [ana, beto].forEach(s => s.close()); await esperar(200);

  // ---------------- 5. Datos basura ----------------
  console.log('--- Datos basura');
  const atacante = await conectar();
  const basura = [null, undefined, 42, 'texto', [], [1, 2], { usuario: {}, password: [] }, { rondaId: 'x', opcion: 'y' },
    { token: { $ne: null } }, 'x'.repeat(200000), { usuario: '<script>alert(1)</script>', password: 'clave' }, NaN, true];
  const eventos = ['registro', 'login', 'reanudar', 'respuesta', 'iniciarPartida', 'reiniciar', 'cerrarSesion', 'sincronizarReloj', 'eventoInexistente'];
  for (const ev of eventos) for (const d of basura) atacante.emit(ev, d, d);
  atacante.emit('sincronizarReloj', 'no-es-numero', 'tampoco', 123);
  await esperar(800);
  const vivo = await conectar().catch(() => null);
  const rtt = vivo && await Promise.race([new Promise(res => vivo.emit('sincronizarReloj', Date.now(), null, res)), esperar(1000).then(() => null)]);
  check(`el servidor sigue respondiendo tras ${eventos.length * basura.length} mensajes basura`, !!rtt);
  vivo && vivo.close(); atacante.close();

  // ---------------- 6. Carga ----------------
  console.log('--- Carga');
  const N = 60;
  const t0 = Date.now();
  const muchos = await Promise.all(Array.from({ length: N }, () => conectar()));
  const tConexion = Date.now() - t0;
  const rtts = await Promise.all(muchos.map(s => new Promise(res => { const e = Date.now(); s.emit('sincronizarReloj', e, null, () => res(Date.now() - e)); })));
  const prom = Math.round(rtts.reduce((a, b) => a + b, 0) / N), max = Math.max(...rtts);
  check(`${N} conexiones simultáneas`, muchos.every(s => s.connected), `conectadas en ${tConexion} ms; RTT promedio ${prom} ms, máximo ${max} ms`);
  muchos.forEach(s => s.close());

  // ---------------- 7. Por la IP de la red local ----------------
  if (process.env.URL_LAN) {
    console.log('--- IP de la red local');
    const lan = await conectar(process.env.URL_LAN).catch(e => e);
    check(`conexión por ${process.env.URL_LAN}`, lan && lan.connected, lan && lan.connected ? 'ok' : String(lan));
    lan && lan.close && lan.close();
  }

  console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
  process.exit(fallos ? 1 : 0);
})();
