// Contas do movimento do jogador. Aqui não entra tecla nem botão: só direção, tempo e mapa.

export const DT_MAX = 0.05; // um quadro nunca vale mais que isto: depois de uma parada, o jogador não atravessa paredes
export const LIMITE = 24000; // o mapa vai de -LIMITE a LIMITE nos dois eixos: 1 km de lado, com o acampamento perto do meio

/** Tempo do quadro em segundos, entre 0 e DT_MAX. */
export const tempoDoQuadro = (ms) => Math.max(0, Math.min(DT_MAX, ms / 1000)) || 0;

/** Direção pedida [direita, trás] virada para onde a câmera olha, em coordenadas do mundo. O comprimento não muda. */
export const paraOMundo = ([dir, tras], { fwd, right }) => [right[0] * dir - fwd[0] * tras, right[1] * dir - fwd[1] * tras];

/** Segura o corpo dentro do mapa e tira só a velocidade que aponta para fora. Devolve true se encostou no limite. */
export function dentroDoMapa(e, lado = LIMITE) {
  let bateu = false;
  for (const [p, v] of [['x', 'vx'], ['y', 'vy']]) {
    if (Math.abs(e[p]) < lado) continue;
    const s = Math.sign(e[p]); e[p] = s * lado; bateu = true;
    if (e[v] * s > 0) e[v] = 0;
  }
  return bateu;
}
