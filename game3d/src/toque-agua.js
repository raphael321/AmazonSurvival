// Avisos de contato com a água: quem mexe na água (personagem, animais, peixes, chuva de galhos)
// só chama estas funções; water.js recolhe a fila e faz as ondas e os respingos.
// Coordenadas do jogo (x leste, y sul), água na altura 0. Fora da água o aviso é ignorado.
const FILA = [];

/** Onda: chame a cada quadro para um corpo que anda na água, ou uma vez para algo que cai.
 *  raio = tamanho do corpo em unidades (pessoa 16, anta 30, dinossauro 60); forca 0 a 1. */
export function tocaAgua(x, y, raio = 16, forca = 0.5) {
  if (FILA.length < 64) FILA.push({ x, y, raio, forca, gotas: 0 });
}

/** Respingo: gotas para cima, espuma e uma onda forte (queda, salto, bote, pisada pesada). */
export function respingaAgua(x, y, forca = 0.6, raio = 16) {
  if (FILA.length < 64) FILA.push({ x, y, raio, forca, gotas: 1 });
}

export function recolheToques() { return FILA.length ? FILA.splice(0) : FILA; }
