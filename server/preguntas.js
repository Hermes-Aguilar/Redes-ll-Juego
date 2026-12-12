/**
 * Generador de preguntas por nivel.
 *
 * Cada pregunta tiene 4 opciones: la correcta y 3 "distractores" cercanos
 * (errores típicos), para que no se pueda adivinar a simple vista.
 */

const NIVELES = [
  { numero: 1, nombre: 'Sumas y restas', descripcion: 'Calienta motores con sumas y restas.' },
  { numero: 2, nombre: 'Multiplicación y división', descripcion: '¡Las tablas de multiplicar al rescate!' },
  { numero: 3, nombre: 'Encuentra el número', descripcion: '¿Qué número falta? Descubre el valor de x.' },
];

/** Entero aleatorio entre min y max (ambos incluidos). */
const azar = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

function mezclar(lista) {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = azar(0, i);
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  return lista;
}

/**
 * Arma 4 opciones: la correcta + distractores únicos y no negativos.
 * @param {number} correcta
 * @param {number[]} candidatos distractores preferidos (errores típicos)
 */
function armarOpciones(correcta, candidatos) {
  const opciones = new Set([correcta]);
  for (const c of candidatos) {
    if (opciones.size === 4) break;
    if (Number.isInteger(c) && c >= 0) opciones.add(c);
  }
  // Si faltan, rellenamos con valores cercanos.
  let paso = 1;
  while (opciones.size < 4) {
    const c = correcta + (Math.random() < 0.5 ? -paso : paso);
    if (c >= 0) opciones.add(c);
    paso++;
  }
  return mezclar([...opciones]);
}

// ----------------------------- Nivel 1 -----------------------------
function sumaOResta() {
  if (Math.random() < 0.5) {
    const a = azar(5, 60), b = azar(3, 40), r = a + b;
    return { texto: `${a} + ${b}`, respuesta: r, distractores: [r + 1, r - 1, r + 10, r - 10] };
  }
  const a = azar(15, 90), b = azar(3, a - 2), r = a - b;
  return { texto: `${a} − ${b}`, respuesta: r, distractores: [r + 1, r - 1, a + b, r + 10] };
}

// ----------------------------- Nivel 2 -----------------------------
function multiplicacionODivision() {
  const a = azar(2, 10), b = azar(2, 10), p = a * b;
  if (Math.random() < 0.5) {
    return { texto: `${a} × ${b}`, respuesta: p, distractores: [p + a, p - a, p + b, (a + 1) * (b - 1)] };
  }
  // División exacta: p ÷ a = b
  return { texto: `${p} ÷ ${a}`, respuesta: b, distractores: [b + 1, b - 1, b + 2, a] };
}

// ----------------------------- Nivel 3 -----------------------------
function ecuacion() {
  const x = azar(2, 15);
  const tipo = azar(1, 3);
  if (tipo === 1) {
    const a = azar(2, 20);
    return { texto: `x + ${a} = ${x + a}`, respuesta: x, distractores: [x + a + a, x + 1, x - 1, x + 2] };
  }
  if (tipo === 2) {
    const a = azar(2, 20);
    return { texto: `x − ${a} = ${x}`, respuesta: x + a, distractores: [x, x + a + 1, x + a - 1, x + a + 2] };
  }
  const a = azar(2, 9);
  return { texto: `${a} × x = ${a * x}`, respuesta: x, distractores: [a * x - a, x + 1, x - 1, x + a] };
}

const GENERADORES = { 1: sumaOResta, 2: multiplicacionODivision, 3: ecuacion };

/**
 * Genera una pregunta para el nivel indicado.
 * @returns {{texto: string, opciones: number[], correcta: number}} correcta = índice en opciones
 */
function generarPregunta(nivel) {
  const generador = GENERADORES[nivel];
  if (!generador) throw new Error(`Nivel desconocido: ${nivel}`);
  const { texto, respuesta, distractores } = generador();
  const opciones = armarOpciones(respuesta, mezclar(distractores));
  return { texto, opciones, correcta: opciones.indexOf(respuesta) };
}

module.exports = { generarPregunta, NIVELES };
