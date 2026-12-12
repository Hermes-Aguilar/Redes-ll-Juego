/**
 * Elementos compartidos por todas las páginas: ventanas de Instrucciones y
 * Acerca de. Cualquier botón con data-abrir="instrucciones" o
 * data-abrir="acerca" abre la ventana correspondiente.
 */

// =====================================================================
// ✏️  DATOS DEL PROYECTO — editar aquí
// =====================================================================
const JUEGO = {
  nombre: 'Duelo Numérico',
  version: '1.0.0',
  materia: 'Redes de Computadoras II',
  escuela: 'Universidad Tecnológica de la Mixteca',
  grupo: '702-A / 702-B',
  fecha: 'Diciembre de 2026',
  creadores: [
    'Hermes Aguilar',
    'Guadalupe Herrera',
    'Joel Geovany',
  ],
};

// =====================================================================

const PLANTILLA_DIALOGOS = `
<dialog id="dialogo-instrucciones" class="dialogo" aria-labelledby="titulo-instrucciones">
  <h2 id="titulo-instrucciones" tabindex="-1">¿Cómo se juega?</h2>
  <ol class="pasos">
    <li><strong>Regístrate</strong> la primera vez con un usuario y una contraseña. Después solo inicia sesión.</li>
    <li>Espera en la <strong>sala</strong> a tus amigos (de 2 a 4 jugadores, cada quien en su computadora).
        Quien llegó primero es el <strong>anfitrión</strong> y presiona <em>Iniciar partida</em>.</li>
    <li>En cada ronda aparece una operación para todos <strong>al mismo tiempo</strong>.
        Elige la respuesta correcta entre 4 opciones antes de que se acabe el tiempo (15 segundos).
        También puedes usar las teclas <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> <kbd>4</kbd>.</li>
    <li>Al final de cada ronda verás los <strong>puntos</strong> de todos.</li>
  </ol>

  <h3>Puntos</h3>
  <ul class="puntos-lista">
    <li><span class="insignia verde">+100</span> por respuesta correcta</li>
    <li><span class="insignia azul">hasta +50</span> extra mientras más rápido contestes</li>
    <li><span class="insignia dorada">+25</span> si eres el primero en acertar</li>
    <li><span class="insignia gris">0</span> si fallas: ¡nunca pierdes puntos!</li>
  </ul>

  <h3>Niveles</h3>
  <ul class="niveles-lista">
    <li><span class="num">1</span> Sumas y restas</li>
    <li><span class="num">2</span> Multiplicación y división</li>
    <li><span class="num">3</span> Encuentra el número (x + 7 = 12)</li>
  </ul>
  <p class="ayuda">Cada nivel tiene 5 rondas. Gana quien tenga más puntos al final.
     El anfitrión puede reiniciar la partida en cualquier momento.</p>

  <form method="dialog" class="botones"><button class="boton">¡Entendido!</button></form>
</dialog>

<dialog id="dialogo-acerca" class="dialogo centrada" aria-labelledby="titulo-acerca">
  <div class="logo-mini" aria-hidden="true">+ − × ÷</div>
  <h2 id="titulo-acerca" tabindex="-1">${JUEGO.nombre}</h2>
  <p class="version">Versión ${JUEGO.version}</p>
  <p>Juego educativo de matemáticas multijugador para niños de 10 a 15 años.</p>
  <h3>Creadores</h3>
  <ul class="creadores">${JUEGO.creadores.map((n) => `<li>${n}</li>`).join('')}</ul>
  <p class="ayuda">${JUEGO.materia} · Grupo ${JUEGO.grupo}<br>${JUEGO.escuela}<br>${JUEGO.fecha}</p>
  <p class="ayuda">Hecho con Node.js, Express y Socket.IO.</p>
  <form method="dialog" class="botones"><button class="boton">Cerrar</button></form>
</dialog>`;

document.body.insertAdjacentHTML('beforeend', PLANTILLA_DIALOGOS);

document.addEventListener('click', (evento) => {
  const boton = evento.target.closest('[data-abrir]');
  if (!boton) return;
  const dialogo = document.getElementById(`dialogo-${boton.dataset.abrir}`);
  if (!dialogo) return;
  dialogo.showModal();
  // El navegador enfoca el botón de abajo; regresamos al inicio del texto.
  dialogo.scrollTop = 0;
  dialogo.querySelector('h2').focus();
});

// Cerrar al hacer clic fuera de la ventana.
document.querySelectorAll('.dialogo').forEach((dialogo) => {
  dialogo.addEventListener('click', (evento) => {
    if (evento.target === dialogo) dialogo.close();
  });
});
