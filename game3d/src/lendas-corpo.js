import { CorpoMapinguari, preparaMapinguari } from './mapinguari.js';
import { CorpoCurupira, preparaCurupira } from './curupira.js';
import { CorpoBoitata, preparaBoitata } from './boitata.js';

/** Corpo de uma lenda, pelo nome: usado pelo jogo (lendas.js) e pelo estúdio. */
export async function fazLenda(quem, scene, base = '', grao = null) {
  if (quem === 'mapinguari') return new CorpoMapinguari(scene, await preparaMapinguari(base));
  if (quem === 'curupira') return new CorpoCurupira(scene, await preparaCurupira(base));
  if (quem === 'boitata') return new CorpoBoitata(scene, await preparaBoitata(base), grao); // grao: o ruído 3D das chamas (campfire.fogo.uGrao)
  throw new Error('lenda desconhecida: ' + quem);
}
