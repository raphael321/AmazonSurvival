// Catálogo de tudo o que se carrega e se fabrica, e a mochila. Sem three e sem página: dá para testar no node
// (tools/estudio/itens.mjs). Base: unity/.../Nucleo/Itens.cs.
//
// Para outra parte do jogo dar um item ao jogador:
//   import { recebe } from './itens.js';
//   const sobrou = recebe('hematita', 2);   // devolve quantos NÃO couberam (0 = guardou tudo)
// O aviso na tela ("+2 Hematita") sai sozinho.

/** tipos: material, comida, remedio, utensilio, ferramenta (uma por casa, vai para a barra), municao */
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
// da caverna: quem extrai é minerio.js
item('material', 100, [
  ['hematita', 'Hematita', 'Minério de ferro, cinza-avermelhado e pesado. Funde com carvão.', { icone: 'minerio', minerio: true, tom: '#7c4a44' }],
  ['cassiterita', 'Cassiterita', 'Minério de estanho, marrom e brilhante.', { icone: 'minerio', minerio: true, tom: '#6a4a32' }],
  ['malaquita', 'Malaquita', 'Minério de cobre, verde em faixas.', { icone: 'minerio', minerio: true, tom: '#3f8a6b' }],
  ['ouro', 'Ouro', 'Pepitas presas na rocha.', { icone: 'minerio', minerio: true, tom: '#d9a83a' }],
  ['ametista', 'Ametista', 'Quartzo roxo, de geodos.', { icone: 'minerio', minerio: true, tom: '#7d5aa6' }],
]);
item('comida', 30, [
  ['camucamu', 'Camu-camu', 'Fruta azeda da beira do rio. A capivara adora.', { vida: 6 }],
  ['castanha', 'Castanha-do-pará', 'Cai em ouriços ao pé da castanheira.', { vida: 10 }],
  ['carne_crua', 'Carne crua', 'Melhor assar antes de comer.', { vida: -6 }],
  ['carne_assada', 'Carne assada', 'Sustenta bem.', { vida: 35 }],
  ['peixe_cru', 'Peixe cru', 'Fisgado no rio. Melhor assar.'],
  ['peixe_assado', 'Peixe assado', 'Assado na brasa, no espeto.'],
]);
item('remedio', 30, [['casca_ipe', 'Casca de ipê', 'Fervida na cuia, vira um chá amargo contra a febre.', { icone: 'madeira', tom: '#8a4a3c' }]]);
item('utensilio', 1, [['cuia', 'Cuia', 'Metade de um fruto de cuieira. Pega água e vai ao fogo para ferver.', { icone: 'cantil' }]]);
item('utensilio', 5, [['no_cipo', 'Nó de cipó', 'Quem está encantado na mata deixa um destes no chão: o Curupira não resiste e para para desatar.', { icone: 'corda', tom: '#7d8a4a' }]]);
item('utensilio', 1, [['garra_mapinguari', 'Garra de Mapinguari', 'Tem o cheiro dele. Com ela na mochila, a onça demora mais para criar coragem.', { icone: 'garra' }]]);
item('utensilio', 5, [['corda_gancho', 'Corda com gancho', 'De frente para um paredão de pedra, E lança. Depois é só subir. X recolhe.', { icone: 'corda', tom: '#c9a86a' }]]);
item('ferramenta', 1, [
  ['facao', 'Facão', 'Abre caminho na mata e colhe fibra em dobro.'],
  ['machado', 'Machado', 'Derruba árvores depressa.'],
  ['espada', 'Espada', 'Só serve para lutar.'],
  ['arco', 'Arco', 'Precisa de flechas.'],
  ['picareta', 'Picareta', 'Quebra pedra e solta minério.'],
]);
ITENS.tocha = { id: 'tocha', nome: 'Tocha', sobre: 'Acende na fogueira. Põe fogo no mato seco; a chuva apaga.', tipo: 'ferramenta', pilha: 5, icone: 'tocha' };
ITENS.lanca = { id: 'lanca', nome: 'Lança', sobre: 'Longo alcance, e dá para arremessar.', tipo: 'ferramenta', pilha: 5, icone: 'lanca' };
item('municao', 60, [['flecha', 'Flecha', 'Para o arco.']]);

/** O que se constrói: gasta o material direto, na hora de colocar. movel = fica solto no chão ou no assoalho. */
export const OBRAS = {};
const obra = (id, nome, sobre, pede, mais) => { OBRAS[id] = { id, nome, sobre, pede, icone: id, ...mais }; };
obra('fundacao', 'Fundação', 'Assoalho sobre esteios. A casa começa por ela; as outras encostam nela.', { madeira: 10, corda: 2 });
obra('parede', 'Parede', 'Ripas de paxiúba amarradas em duas travessas.', { madeira: 5, corda: 1 });
obra('parede_porta', 'Parede com vão', 'Recebe uma porta.', { madeira: 4, corda: 1 });
obra('parede_janela', 'Parede com janela', 'Janela com aba de palha.', { madeira: 4, palha: 3, corda: 1 });
obra('porta', 'Porta', 'Encaixa na parede com vão.', { madeira: 3, corda: 1 });
obra('telhado', 'Telhado de palha', 'Precisa de uma parede embaixo. Duas águas se encontram na cumeeira.', { madeira: 4, palha: 10, corda: 1 });
obra('empena', 'Empena', 'Fecha o triângulo entre a parede e o telhado.', { madeira: 3, corda: 1 });
obra('escada', 'Escada', 'Da beira da fundação ao chão, ou do piso de cima ao assoalho de baixo.', { madeira: 4, corda: 1 });
obra('cerca', 'Guarda-corpo', 'Para a varanda.', { madeira: 2, corda: 1 });
obra('piso', 'Piso de cima', 'O segundo andar, apoiado nas paredes.', { madeira: 7, corda: 1 });
obra('fogueira', 'Fogueira', 'Para cozinhar, fazer carvão e fundir minério. À noite, com lenha, a onça não chega perto.', { madeira: 4, pedra: 8 }, { movel: true });
obra('bancada', 'Bancada', 'Para fazer ferramentas de ferro.', { madeira: 8, pedra: 4, corda: 2 }, { movel: true });
obra('bau', 'Baú', 'Guarda o que não cabe na mochila.', { madeira: 6, corda: 1 }, { movel: true });
obra('canoa', 'Canoa', 'Um tronco escavado a fogo. Faça na margem, empurre até boiar e reme. Com a cheia ela entra na mata.', { madeira: 20, carvao: 4, corda: 2 }, { movel: true });
obra('rede', 'Rede', 'Você acorda aqui se desmaiar.', { madeira: 4, fibra: 12, corda: 2 }, { movel: true });

// linha: comprimento em metros; fica direto no chão e uma peça continua da ponta da outra
obra('palicada', 'Paliçada', 'Estacas fincadas no chão. Feche a volta inteira e nenhuma onça entra.', { madeira: 6, corda: 1 }, { movel: true, linha: 3 });
obra('portao', 'Portão', 'A passagem da paliçada. Aberto, deixa passar qualquer um.', { madeira: 8, corda: 2 }, { movel: true, linha: 3 });

/** Receitas da mochila. onde: maos, bancada ou fogueira (tem de haver uma por perto). */
export const RECEITAS = [];
const rec = (faz, qtd, onde, segundos, pede) => RECEITAS.push({ faz, qtd, onde, segundos, pede });
rec('corda', 1, 'maos', 1, { fibra: 5 });
rec('no_cipo', 1, 'maos', 1.5, { fibra: 6 });
rec('corda_gancho', 1, 'maos', 3, { corda: 4, madeira: 2, pedra: 1 });
rec('flecha', 5, 'maos', 1.5, { madeira: 1, pedra: 1, fibra: 2 });
rec('lanca', 1, 'maos', 2, { madeira: 2, pedra: 1, corda: 1 });
rec('tocha', 1, 'maos', 1.5, { madeira: 1, fibra: 3 });
rec('picareta', 1, 'maos', 2.5, { madeira: 2, pedra: 4, corda: 1 });
rec('facao', 1, 'bancada', 3, { madeira: 1, ferro: 3, corda: 1 });
rec('machado', 1, 'bancada', 3, { madeira: 2, ferro: 4, corda: 1 });
rec('espada', 1, 'bancada', 4, { madeira: 1, ferro: 6, couro: 1 });
rec('arco', 1, 'bancada', 3, { madeira: 3, corda: 2 });
rec('carvao', 2, 'fogueira', 3, { madeira: 2 });
rec('ferro', 1, 'fogueira', 4, { hematita: 2, carvao: 1 });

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

/** A mochila do jogador: uma só no jogo inteiro.
 *  mochila.aoSobrar(id, n): recebe o que não coube em quem não sabe devolver (coleta.js larga no chão).
 *  mochila.aoUsar = (id) => true: chamada ao clicar em "Comer" ou "Usar" na tela. Devolver true gasta um item. */
export const mochila = new Mochila();
/** Dá um item ao jogador. Devolve quantos não couberam: quem chamou deixa esse resto no mundo. */
export const recebe = (id, n = 1) => mochila.poe(id, n);
