// Pruebas del día 4: preguntas, tiempos, puntos, niveles, fin del juego y reinicio.
const { io } = require('socket.io-client');
const url = process.env.URL;
const esperar = ms => new Promise(r => setTimeout(r, ms));
const conectar = () => new Promise(r => { const s = io(url, { forceNew: true }); s.on('connect', () => r(s)); });
const pedir = (s, ev, d) => new Promise(r => { s.once(ev + 'Resultado', r); s.emit(ev, d); });
const sig = (s, ev, ms = 4000) => Promise.race([new Promise(r => s.once(ev, r)), esperar(ms).then(() => null)]);
let fallos = 0;
const check = (n, c, x) => { console.log((c ? 'OK  ' : 'FALLA ') + n + (x !== undefined ? '  → ' + x : '')); if (!c) fallos++; };
const resolver = (t) => { t = t.replace('−', '-').replace('×', '*').replace('÷', '/'); if (t.includes('x')) { const [l, r] = t.split('='); for (let x = 0; x < 500; x++) if (eval(l.replace('x', x)) == Number(r)) return x; } return eval(t); };
(async () => {
  const s = {};
  for (const n of ['Ana', 'Beto', 'Caro']) { s[n] = await conectar(); await pedir(s[n], 'registro', { usuario: n, password: 'clave' }); await pedir(s[n], 'login', { usuario: n, password: 'clave' }); }
  const errores = []; Object.values(s).forEach(x => x.on('error', e => errores.push(e.mensaje)));

  const prep = sig(s.Beto, 'prepararNivel');
  const p1 = sig(s.Caro, 'nuevaPregunta');
  s.Ana.emit('iniciarPartida');
  const pn = await prep;
  check('llega prepararNivel 1', pn && pn.nivel === 1, pn && pn.nombre);
  let q = await p1;
  check('nuevaPregunta no revela la respuesta', q && !('correcta' in q) && q.opciones.length === 4, q && `${q.texto} ${JSON.stringify(q.opciones)}`);
  const ok = q.opciones.indexOf(resolver(q.texto)), mal = (ok + 1) % 4;

  // Ronda 1: Ana correcta rápido, Beto correcta después, Caro incorrecta → cierra sin esperar el reloj
  const t0 = Date.now();
  const fin = sig(s.Ana, 'finRonda');
  s.Ana.emit('respuesta', { rondaId: q.rondaId, opcion: ok });
  await esperar(400);
  s.Ana.emit('respuesta', { rondaId: q.rondaId, opcion: mal }); // duplicada
  s.Beto.emit('respuesta', { rondaId: q.rondaId, opcion: 7 });  // inválida
  s.Beto.emit('respuesta', { rondaId: q.rondaId, opcion: ok });
  s.Caro.emit('respuesta', { rondaId: q.rondaId, opcion: mal });
  let f = await fin;
  const dur = Date.now() - t0;
  check('la ronda cierra en cuanto todos responden', f && dur < 1200, `${dur} ms`);
  const r = Object.fromEntries(f.resultados.map(x => [x.usuario, x]));
  check('correcta = la del servidor', f.correcta === ok);
  check('Ana: primera, con bono', r.Ana.acerto && r.Ana.primero && r.Ana.puntos >= 125 + 40, `${r.Ana.puntos} pts, ${r.Ana.tiempoMs} ms`);
  check('Beto: correcto, menos puntos que Ana', r.Beto.acerto && !r.Beto.primero && r.Beto.puntos < r.Ana.puntos && r.Beto.puntos >= 100, `${r.Beto.puntos} pts, ${r.Beto.tiempoMs} ms`);
  check('Caro: 0 puntos y mensaje positivo', !r.Caro.acerto && r.Caro.puntos === 0, r.Caro.mensaje);
  check('respuesta duplicada e inválida rechazadas', errores.includes('Ya respondiste esta ronda.') && errores.includes('Opción no válida.'), errores.join(' | '));
  check('marcador ordenado', f.marcador[0].usuario === 'Ana');

  // Ronda 2: nadie responde → cierra por tiempo
  q = await sig(s.Ana, 'nuevaPregunta');
  const t1 = Date.now();
  f = await sig(s.Ana, 'finRonda');
  const dur2 = Date.now() - t1;
  check('sin respuestas, cierra al acabarse el tiempo', f && dur2 >= 1500 && dur2 < 2300 && f.resultados.every(x => x.puntos === 0), `${dur2} ms`);
  // respuesta tardía a ronda vieja
  errores.length = 0; s.Beto.emit('respuesta', { rondaId: q.rondaId, opcion: 0 }); await esperar(100);
  check('respuesta a ronda vieja rechazada', errores.includes('Esa ronda ya terminó.'));

  const fn = await sig(s.Ana, 'finNivel');
  check('finNivel tras 2 rondas', fn && /Nivel 1 completado/.test(fn.mensaje), fn && fn.mensaje);
  const pn2 = await sig(s.Ana, 'prepararNivel');
  check('empieza el nivel 2', pn2 && pn2.nivel === 2, pn2 && pn2.nombre);

  // Nivel 2, ronda 1: Caro se desconecta; Ana y Beto responden → la ronda cierra
  q = await sig(s.Ana, 'nuevaPregunta');
  check('pregunta de nivel 2', q.nivel === 2, q.texto);
  s.Caro.close(); await esperar(150);
  const fin3 = sig(s.Ana, 'finRonda', 1000);
  const ok2 = q.opciones.indexOf(resolver(q.texto));
  s.Ana.emit('respuesta', { rondaId: q.rondaId, opcion: ok2 });
  s.Beto.emit('respuesta', { rondaId: q.rondaId, opcion: ok2 });
  f = await fin3;
  check('si alguien se va, la partida sigue con los demás', f && f.resultados.length === 2 && f.marcador.length === 2);

  await sig(s.Ana, 'nuevaPregunta');
  const lobbyFinal = new Promise(res => s.Beto.on('lobby', l => { if (l.estado === 'espera') res(l); }));
  const fj = await sig(s.Ana, 'finJuego', 5000);
  check('finJuego con ganador', fj && fj.ganadores.length >= 1 && fj.marcador.length === 2, fj && fj.mensaje);
  const lf = await Promise.race([lobbyFinal, esperar(1000).then(() => null)]);
  check('al terminar, la sala vuelve a espera', lf && lf.estado === 'espera');

  // Volver a jugar y reiniciar a media partida
  const prepA = sig(s.Beto, 'prepararNivel');
  s.Ana.emit('iniciarPartida');
  await prepA; await sig(s.Ana, 'nuevaPregunta');
  errores.length = 0;
  const noReinicio = sig(s.Beto, 'prepararNivel', 400);
  s.Beto.emit('reiniciar');
  check('un no-anfitrión no puede reiniciar', (await noReinicio) === null);
  const reinicio = sig(s.Beto, 'prepararNivel');
  s.Ana.emit('reiniciar');
  const pr = await reinicio;
  check('el anfitrión reinicia desde el nivel 1', pr && pr.nivel === 1);
  const fr = await sig(s.Beto, 'finRonda', 2500);
  // Si queda 1 jugador, se detiene
  const detenida = new Promise(res => s.Ana.on('error', e => { if (/pocos/.test(e.mensaje)) res(e.mensaje); }));
  s.Beto.close();
  const msg = await Promise.race([detenida, esperar(1500).then(() => null)]);
  check('con 1 jugador la partida se detiene', msg && /pocos/.test(msg), msg);
  await esperar(50); const extra = await sig(s.Ana, 'nuevaPregunta', 2500);
  check('después de detenerse no llegan más preguntas', extra === null);
  s.Ana.close();
  console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
  process.exit(fallos ? 1 : 0);
})();
