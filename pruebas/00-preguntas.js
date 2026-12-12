// Pruebas del generador de preguntas: 4 opciones distintas, no negativas, y la
// marcada como correcta realmente lo es.
const { generarPregunta, NIVELES } = require('../server/preguntas');

const resolver = (texto) => {
  const t = texto.replace('−', '-').replace('×', '*').replace('÷', '/');
  if (t.includes('x')) {
    const [izq, der] = t.split('=');
    for (let x = 0; x < 500; x++) if (eval(izq.replace('x', x)) === Number(der)) return x;
    return NaN;
  }
  return eval(t);
};

let errores = 0;
const POR_NIVEL = 20000;
for (const { numero, nombre } of NIVELES) {
  for (let i = 0; i < POR_NIVEL; i++) {
    const p = generarPregunta(numero);
    const malas = p.opciones.length !== 4
      || new Set(p.opciones).size !== 4
      || p.opciones.some((o) => !Number.isInteger(o) || o < 0)
      || resolver(p.texto) !== p.opciones[p.correcta];
    if (malas) { errores++; if (errores < 5) console.log('FALLA', numero, p); }
  }
  const ejemplo = generarPregunta(numero);
  console.log(`OK  Nivel ${numero} (${nombre}): ${POR_NIVEL} preguntas revisadas  → p. ej. ${ejemplo.texto} = ${ejemplo.opciones[ejemplo.correcta]}`);
}
console.log(errores ? `\n${errores} pregunta(s) incorrecta(s)` : '\nTodas las pruebas pasaron');
process.exit(errores ? 1 : 0);
