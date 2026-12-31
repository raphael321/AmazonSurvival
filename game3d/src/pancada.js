// O peso de cada acerto. Uma tabela só, para o jogo inteiro ficar na mesma medida: quanto o golpe segura na mão (parada, em segundos),
// quanto a câmera leva (tranco, 0 a 1) e quantas lascas ou gotas saem. Quem mata, derruba ou pega a onça sem fôlego sente mais.
const PESO = { facao: 0.75, tocha: 0.55, lanca: 0.9, espada: 1, picareta: 1.15, machado: 1.35 };

/** onde: 'carne' ou 'duro'; forte: abateu, derrubou ou acertou em cheio. A parada nunca passa de 0,12 s: acima disso parece travamento. */
export function pancada(arma, onde, forte = false) {
  const p = PESO[arma] ?? 1, duro = onde === 'duro';
  return { para: Math.min(0.12, (duro ? 0.055 : 0.045) * p + (forte ? 0.045 : 0)), tranco: Math.min(1, (duro ? 0.6 : 0.42) * p + (forte ? 0.3 : 0)), lascas: Math.round((duro ? 9 : 8) * p + (forte ? 5 : 0)) };
}
