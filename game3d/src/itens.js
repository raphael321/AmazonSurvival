// Catálogo de tudo o que se carrega e se fabrica, e a mochila. Sem three e sem página: dá para testar no node
// (tools/estudio/itens.mjs). Base: unity/.../Nucleo/Itens.cs.
//
// Para outra parte do jogo dar um item ao jogador:
//   import { recebe } from './itens.js';
//   const sobrou = recebe('minerio_ferro', 2);   // devolve quantos NÃO couberam (0 = guardou tudo)
// O aviso na tela ("+2 Minério de ferro") sai sozinho.

/** tipos: material, comida, ferramenta (uma por casa, vai para a barra), municao, obra (peça ou móvel da base) */
export const ITENS = {};
const item = (tipo, pilha, lista) => { for (const [id, nome, sobre, mais] of lista) ITENS[id] = { id, nome, sobre, tipo, pilha, icone: id, ...mais }; };

item('material', 100, [
  ['madeira', 'Madeira', 'Das árvores derrubadas e dos galhos caídos.'],
  ['pedra', 'Pedra', 'Solta no chão, ou quebrada com a picareta.'],
  ['fibra', 'Fibra', 'De folhas e capins. Trançada, vira corda.'],
  ['palha', 'Palha', 'Folha de ubim e de outras palmeiras, para o telhado.'],
  ['corda', 'Corda', 'Fibra trançada. Amarra quase tudo.'],
  ['couro', 'Couro', 'Dos animais abatidos.'],
  ['carvao', 'Carvão', 'Madeira queimada na fogueira.'],
  ['ferro', 'Ferro', 'Minério fundido na fogueira com carvão.'],
]);
// da caverna: quem põe na mochila é cave.js
item('material', 100, [
  ['minerio_ferro', 'Minério de ferro', 'Hematita, cinza-avermelhada e pesada. Funde com carvão.', { icone: 'minerio', minerio: true }],
  ['minerio_manganes', 'Manganês', 'Pedra preta que suja a mão de fuligem.', { minerio: true, tom: '#3b3a40' }],
  ['cassiterita', 'Cassiterita', 'Minério de estanho, marrom e brilhante.', { minerio: true, tom: '#6a4a32' }],
  ['minerio_cobre', 'Minério de cobre', 'Verde de malaquita por fora, cor de latão por dentro.', { minerio: true, tom: '#3f8a6b' }],
  ['ouro', 'Ouro', 'Pepitas presas no quartzo.', { minerio: true, tom: '#d9a83a' }],
  ['quartzo', 'Quartzo', 'Cristal claro e duro. Risca o aço.', { minerio: true, tom: '#d5d9da' }],
  ['ametista', 'Ametista', 'Quartzo roxo, de geodos.', { minerio: true, tom: '#7d5aa6' }],
]);
item('comida', 30, [
  ['camucamu', 'Camu-camu', 'Fruta azeda da beira do rio. A capivara adora.', { vida: 6 }],
  ['castanha', 'Castanha-do-pará', 'Cai em ouriços ao pé da castanheira.', { vida: 10 }],
  ['carne_crua', 'Carne crua', 'Melhor assar antes de comer.', { vida: -6 }],
  ['carne_assada', 'Carne assada', 'Sustenta bem.', { vida: 35 }],
]);
item('ferramenta', 1, [
  ['facao', 'Facão', 'Abre caminho na mata e colhe fibra em dobro.'],
  ['machado', 'Machado', 'Derruba árvores depressa.'],
  ['espada', 'Espada', 'Só serve para lutar.'],
  ['arco', 'Arco', 'Precisa de flechas.'],
  ['picareta', 'Picareta', 'Quebra pedra e solta minério.'],
]);
ITENS.lanca = { id: 'lanca', nome: 'Lança', sobre: 'Longo alcance, e dá para arremessar.', tipo: 'ferramenta', pilha: 5, icone: 'lanca' };
item('municao', 60, [['flecha', 'Flecha', 'Para o arco.']]);

/** Receitas da mochila. onde: maos, bancada ou fogueira (tem de haver uma por perto). */
export const RECEITAS = [];
const rec = (faz, qtd, onde, segundos, pede) => RECEITAS.push({ faz, qtd, onde, segundos, pede });
rec('corda', 1, 'maos', 1, { fibra: 5 });
rec('flecha', 5, 'maos', 1.5, { madeira: 1, pedra: 1, fibra: 2 });
rec('lanca', 1, 'maos', 2, { madeira: 2, pedra: 1, corda: 1 });
rec('picareta', 1, 'maos', 2.5, { madeira: 2, pedra: 4, corda: 1 });
rec('facao', 1, 'bancada', 3, { madeira: 1, ferro: 3, corda: 1 });
rec('machado', 1, 'bancada', 3, { madeira: 2, ferro: 4, corda: 1 });
rec('espada', 1, 'bancada', 4, { madeira: 1, ferro: 6, couro: 1 });
rec('arco', 1, 'bancada', 3, { madeira: 3, corda: 2 });
rec('carne_assada', 1, 'fogueira', 3, { carne_crua: 1 });
rec('carvao', 2, 'fogueira', 3, { madeira: 2 });
rec('ferro', 1, 'fogueira', 4, { minerio_ferro: 2, carvao: 1 });

export class Mochila {
  constructor(casas = 30) { this.casas = new Array(casas).fill(null); this.ouvintes = new Set(); }

  /** f(id, quanto) a cada mudança: positivo entrou, negativo saiu, 0 só mudou de lugar */
  ouve(f) { this.ouvintes.add(f); return () => this.ouvintes.delete(f); }
  avisa(id, n) { for (const f of this.ouvintes) f(id, n); }

  conta(id) { let n = 0; for (const c of this.casas) if (c && c.id === id) n += c.n; return n; }

  /** Quantos ainda cabem deste item. */
  cabe(id) {
    const max = ITENS[id].pilha; let n = 0;
    for (const c of this.casas) n += !c ? max : c.id === id ? max - c.n : 0;
    return n;
  }

  /** Guarda e devolve quantos não couberam. */
  poe(id, n = 1) {
    const I = ITENS[id];
    if (!I) throw new Error('item sem cadastro em itens.js: ' + id);
    const pediu = (n = Math.max(0, Math.floor(n)));
    for (const c of this.casas) if (n > 0 && c && c.id === id && c.n < I.pilha) { const k = Math.min(n, I.pilha - c.n); c.n += k; n -= k; }
    for (let i = 0; i < this.casas.length && n > 0; i++) if (!this.casas[i]) { const k = Math.min(n, I.pilha); this.casas[i] = { id, n: k }; n -= k; }
    if (pediu > n) this.avisa(id, pediu - n);
    return n;
  }

  /** Tira n, ou nada se não houver tudo isso. */
  tira(id, n = 1) {
    if (this.conta(id) < n) return false;
    let falta = n;
    for (let i = this.casas.length - 1; i >= 0 && falta > 0; i--) {
      const c = this.casas[i];
      if (!c || c.id !== id) continue;
      const k = Math.min(falta, c.n); c.n -= k; falta -= k;
      if (!c.n) this.casas[i] = null;
    }
    if (n) this.avisa(id, -n);
    return true;
  }

  /** Arrasta da casa a para a casa b (de outra mochila ou baú, se vier): junta pilhas iguais ou troca. */
  move(a, b, outra = this) {
    const x = this.casas[a], y = outra.casas[b];
    if (!x || (outra === this && a === b)) return;
    if (y && y.id === x.id && y.n < ITENS[y.id].pilha) {
      const k = Math.min(x.n, ITENS[y.id].pilha - y.n); y.n += k; x.n -= k;
      if (!x.n) this.casas[a] = null;
    } else { this.casas[a] = y; outra.casas[b] = x; }
    this.avisa(x.id, 0); if (outra !== this) outra.avisa(x.id, 0);
  }

  tem(pede) { for (const id in pede) if (this.conta(id) < pede[id]) return false; return true; }

  /** Gasta uma lista de material inteira, ou nada. */
  gasta(pede) { if (!this.tem(pede)) return false; for (const id in pede) this.tira(id, pede[id]); return true; }

  /** Faz a receita. Se o resultado não couber, devolve o material e não faz. */
  fabrica(r) {
    if (!this.tem(r.pede)) return 'falta';
    const antes = this.casas.map((c) => c && { ...c }), ouv = this.ouvintes;
    this.ouvintes = new Set(); // ninguém é avisado de uma tentativa que pode ser desfeita
    this.gasta(r.pede); const sobra = this.poe(r.faz, r.qtd);
    this.ouvintes = ouv;
    if (sobra) { this.casas = antes; return 'cheia'; }
    for (const id in r.pede) this.avisa(id, -r.pede[id]);
    this.avisa(r.faz, r.qtd);
    return 'fez';
  }

  guarda() { return this.casas.map((c) => c && [c.id, c.n]); }
  /** Item que não existe mais num jogo salvo antigo é ignorado. */
  volta(lista) { this.casas = this.casas.map((_, i) => { const c = lista[i]; return c && ITENS[c[0]] && c[1] > 0 ? { id: c[0], n: Math.min(c[1], ITENS[c[0]].pilha) } : null; }); this.avisa(null, 0); }
}

/** A mochila do jogador: uma só no jogo inteiro. */
export const mochila = new Mochila();
/** Dá um item ao jogador. Devolve quantos não couberam: quem chamou deixa esse resto no mundo. */
export const recebe = (id, n = 1) => mochila.poe(id, n);
