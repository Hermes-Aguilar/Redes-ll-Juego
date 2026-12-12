/**
 * Ejecuta todas las pruebas:  npm test
 *
 * Para cada grupo de pruebas levanta un servidor propio (en otro puerto, con un
 * archivo de usuarios temporal y tiempos cortos), corre las pruebas con clientes
 * Socket.IO reales y lo apaga. No toca data/usuarios.json.
 */
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const RAPIDO = { TIEMPO_RONDA_MS: '1500', PAUSA_RESULTADOS_MS: '300', CUENTA_NIVEL_MS: '300', GRACIA_RECONEXION_MS: '800' };

const GRUPOS = [
  { archivo: '00-preguntas.js', sinServidor: true },
  { archivo: '01-registro-login.js', env: {} },
  { archivo: '02-sala.js', env: { ...RAPIDO } },
  { archivo: '03-partida.js', env: { ...RAPIDO, RONDAS_POR_NIVEL: '2', NIVELES: '2' } },
  { archivo: '04-red.js', env: { ...RAPIDO, RONDAS_POR_NIVEL: '3', NIVELES: '1' } },
];

const ipLan = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal)?.address;

function levantarServidor(puerto, env) {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'duelo-pruebas-'));
  const servidor = spawn(process.execPath, ['server/index.js'], {
    cwd: RAIZ,
    env: { ...process.env, ...env, PORT: String(puerto), USUARIOS_ARCHIVO: path.join(carpeta, 'usuarios.json') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let salida = '';
  servidor.stdout.on('data', (d) => { salida += d; });
  servidor.stderr.on('data', (d) => { salida += d; });
  const listo = new Promise((resolver, rechazar) => {
    const revisar = setInterval(() => {
      if (salida.includes('servidor en ejecución')) { clearInterval(revisar); resolver(); }
    }, 50);
    servidor.on('exit', (codigo) => { clearInterval(revisar); rechazar(new Error(`El servidor terminó (código ${codigo}):\n${salida}`)); });
  });
  return { servidor, listo, carpeta, salida: () => salida };
}

(async () => {
  let fallidos = 0;
  for (const [i, grupo] of GRUPOS.entries()) {
    console.log(`\n========== ${grupo.archivo} ==========`);
    const puerto = 4100 + i;
    let srv = null;
    try {
      if (!grupo.sinServidor) {
        srv = levantarServidor(puerto, grupo.env);
        await srv.listo;
      }
      const resultado = spawnSync(process.execPath, [path.join(__dirname, grupo.archivo)], {
        env: { ...process.env, URL: `http://localhost:${puerto}`, URL_LAN: ipLan ? `http://${ipLan}:${puerto}` : '' },
        stdio: 'inherit',
        timeout: 90_000,
      });
      if (resultado.status !== 0) fallidos++;
      if (srv && /\[error\]/.test(srv.salida())) {
        console.log('FALLA el servidor registró errores:\n' + srv.salida().split('\n').filter((l) => l.includes('[error]')).join('\n'));
        fallidos++;
      }
    } catch (err) {
      console.error(err.message);
      fallidos++;
    } finally {
      if (srv) {
        srv.servidor.kill();
        fs.rmSync(srv.carpeta, { recursive: true, force: true });
      }
    }
  }
  console.log(fallidos ? `\n✘ ${fallidos} grupo(s) con fallas` : `\n✔ Los ${GRUPOS.length} grupos de pruebas pasaron`);
  process.exit(fallidos ? 1 : 0);
})();
