/**
 * Registro y autenticación de jugadores.
 *
 * Los usuarios se guardan en data/usuarios.json. Nunca se guarda la contraseña
 * en texto plano: solo su hash generado con bcrypt (incluye una "sal" aleatoria,
 * así dos contraseñas iguales producen hashes distintos).
 */
const fs = require('node:fs/promises');
const path = require('node:path');
const bcrypt = require('bcryptjs');

// Se puede cambiar con la variable USUARIOS_ARCHIVO (útil para pruebas).
const ARCHIVO = process.env.USUARIOS_ARCHIVO
  || path.join(__dirname, '..', 'data', 'usuarios.json');
const COSTO_HASH = 10;

// Reglas de validación (pensadas para niños: fáciles de entender).
const USUARIO_REGEX = /^[A-Za-z0-9_ñÑáéíóúÁÉÍÓÚ]{3,15}$/;
const PASSWORD_MIN = 4;
const PASSWORD_MAX = 30;

// Copia en memoria del archivo. Se carga una vez al arrancar.
let usuarios = null;
// Cadena de promesas para que dos escrituras nunca se encimen.
let colaEscritura = Promise.resolve();

/** Clave interna sin distinguir mayúsculas: "Ana" y "ana" son el mismo usuario. */
const clave = (nombre) => nombre.toLowerCase();

async function cargar() {
  if (usuarios) return usuarios;
  try {
    usuarios = JSON.parse(await fs.readFile(ARCHIVO, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    usuarios = {}; // Primera ejecución: todavía no existe el archivo.
  }
  return usuarios;
}

/** Guarda en disco de forma atómica: escribe un temporal y luego lo renombra. */
function guardar() {
  colaEscritura = colaEscritura.then(async () => {
    await fs.mkdir(path.dirname(ARCHIVO), { recursive: true });
    const temporal = `${ARCHIVO}.tmp`;
    await fs.writeFile(temporal, JSON.stringify(usuarios, null, 2));
    await fs.rename(temporal, ARCHIVO);
  });
  return colaEscritura;
}

function validar(usuario, password) {
  if (typeof usuario !== 'string' || typeof password !== 'string') {
    return 'Escribe tu usuario y tu contraseña.';
  }
  if (!USUARIO_REGEX.test(usuario)) {
    return 'El usuario debe tener de 3 a 15 letras o números, sin espacios.';
  }
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
    return `La contraseña debe tener de ${PASSWORD_MIN} a ${PASSWORD_MAX} caracteres.`;
  }
  return null;
}

/**
 * Crea un usuario nuevo.
 * @returns {Promise<{ok: boolean, mensaje: string, usuario?: string}>}
 */
async function registrar(usuario, password) {
  usuario = typeof usuario === 'string' ? usuario.trim() : usuario;
  const error = validar(usuario, password);
  if (error) return { ok: false, mensaje: error };

  await cargar();
  if (usuarios[clave(usuario)]) {
    return { ok: false, mensaje: 'Ese nombre ya está ocupado. ¡Prueba con otro!' };
  }
  const hash = await bcrypt.hash(password, COSTO_HASH);
  // Volvemos a revisar: otro registro pudo terminar mientras calculábamos el hash.
  if (usuarios[clave(usuario)]) {
    return { ok: false, mensaje: 'Ese nombre ya está ocupado. ¡Prueba con otro!' };
  }
  usuarios[clave(usuario)] = { nombre: usuario, hash, creado: new Date().toISOString() };
  await guardar();
  return { ok: true, mensaje: `¡Listo, ${usuario}! Ya puedes iniciar sesión.`, usuario };
}

/**
 * Comprueba usuario y contraseña.
 * @returns {Promise<{ok: boolean, mensaje: string, usuario?: string}>}
 */
async function autenticar(usuario, password) {
  usuario = typeof usuario === 'string' ? usuario.trim() : usuario;
  if (typeof usuario !== 'string' || typeof password !== 'string' || !usuario || !password) {
    return { ok: false, mensaje: 'Escribe tu usuario y tu contraseña.' };
  }
  await cargar();
  const registro = usuarios[clave(usuario)];
  // Mismo mensaje si no existe el usuario o si la contraseña es incorrecta,
  // para no revelar qué nombres están registrados.
  const valido = registro ? await bcrypt.compare(password, registro.hash) : false;
  if (!valido) {
    return { ok: false, mensaje: 'Usuario o contraseña incorrectos. ¡Inténtalo de nuevo!' };
  }
  return { ok: true, mensaje: `¡Hola de nuevo, ${registro.nombre}!`, usuario: registro.nombre };
}

module.exports = { registrar, autenticar, clave };
