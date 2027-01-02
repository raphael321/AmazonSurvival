// Regras de encaixe de uma casa, em módulos de 3 x 3 x 2,8 m, sem three e sem página (prova: tools/estudio/casa.mjs).
// Base: unity/.../Nucleo/Construcao.cs. Camadas independentes: chão, borda (paredes, cercas), porta, telhado, escada.
//
// Vaga = [i, j, andar, lado]. lado -1 ocupa a célula; 0 = borda de z menor; 1 = borda de x menor.
// Medidas no espaço da casa, em metros: x, y (altura), z. giro: quartos de volta em torno de Y.
export const LADO = 3, ALTO = 2.8;

const CAMADA = { fundacao: 'chao', piso: 'chao', telhado: 'telhado', porta: 'porta', escada: 'escada' };
export const camadaDe = (t) => CAMADA[t] || 'borda';
export const deBorda = (t) => !['chao', 'telhado'].includes(camadaDe(t));
const ehParede = (t) => t === 'parede' || t === 'parede_porta' || t === 'parede_janela';
const chave = (v, camada) => v.join() + camada;
const bordas = (i, j, a) => [[i, j, a, 0], [i, j, a, 1], [i, j + 1, a, 0], [i + 1, j, a, 1]];
const vizinhas = (i, j) => [[i, j - 1], [i - 1, j], [i, j + 1], [i + 1, j]];
const lados = ([i, j, , l]) => (l === 0 ? [[i, j], [i, j - 1]] : [[i, j], [i - 1, j]]); // as duas células que dividem a borda
const cobre = (t, v) => v[2] > 0 && (t === 'piso' || t === 'telhado');
const quarto = (g) => ((g % 4) + 4) % 4;

export class Casa {
  constructor() { this.pecas = []; this.mapa = new Map(); }

  em(v, camada) { return this.mapa.get(chave(v, camada)); }
  chao(i, j, a) { return this.em([i, j, a, -1], 'chao'); }
  parede(v) { const p = this.em(v, 'borda'); return p && ehParede(p.tipo) ? p : null; }

  /** Tem apoio? firmes = conjunto das peças que já se sabe de pé; sem ele, vale tudo o que existe. */
  apoiada(t, v, firmes) {
    const F = (p) => p && (!firmes || firmes.has(p)), [i, j, a, l] = v;
    const sobreParede = (ci, cj) => bordas(ci, cj, a - 1).some((b) => F(this.parede(b)));
    switch (camadaDe(t)) {
      case 'chao':
        if (t === 'fundacao') return a === 0 && (!!firmes || !this.pecas.length || vizinhas(i, j).some((c) => this.chao(...c, 0)));
        // sobre paredes do andar de baixo, ou em balanço de um módulo a partir de um piso apoiado
        return a >= 1 && (sobreParede(i, j) || vizinhas(i, j).some((c) => F(this.chao(...c, a)) && sobreParede(...c)));
      case 'telhado': return a >= 1 && (sobreParede(i, j) || vizinhas(i, j).some((c) => F(this.em([...c, a, -1], 'telhado')) && sobreParede(...c)));
      case 'porta': { const p = this.em(v, 'borda'); return !!p && p.tipo === 'parede_porta' && F(p); }
      case 'escada': { // desce do único lado com assoalho: até o mato, no térreo; até o assoalho de baixo, no andar de cima
        const [de, outra] = lados(v).sort((p, q) => !!this.chao(...q, a) - !!this.chao(...p, a));
        return !!F(this.chao(...de, a)) && !this.chao(...outra, a) && (a === 0 || !!F(this.chao(...outra, a - 1)));
      }
      default:
        if (lados(v).some((c) => F(this.chao(...c, a)))) return true;
        return t !== 'cerca' && a >= 1 && !!F(this.parede([i, j, a - 1, l]));
    }
  }

  cabe(t, v) {
    if (deBorda(t) !== v[3] >= 0 || this.em(v, camadaDe(t))) return false;
    if (t === 'telhado' && this.em(v, 'chao')) return false;
    if (t === 'piso' && this.em(v, 'telhado')) return false;
    // o vão por onde a escada de dentro passa fica aberto
    if (cobre(t, v) && bordas(v[0], v[1], v[2]).some((b) => this.em(b, 'escada'))) return false;
    if (t === 'escada' && v[2] > 0 && lados(v).some((c) => this.em([...c, v[2], -1], 'telhado'))) return false;
    // a escada e a cerca fechariam a mesma passagem
    if (t === 'escada' && this.em(v, 'borda')?.tipo === 'cerca') return false;
    if (t === 'cerca' && this.em(v, 'escada')) return false;
    return !!this.apoiada(t, v, null);
  }

  /** giro: o que o jogador pediu, somado à posição natural da peça. */
  poe(t, v, giro = 0) { return this.cabe(t, v) ? this.junta({ tipo: t, vaga: v, giro: quarto(this.natural(t, v) + giro * (deBorda(t) ? 2 : 1)) }) : null; }
  junta(p) { this.pecas.push(p); this.mapa.set(chave(p.vaga, camadaDe(p.tipo)), p); return p; }

  /** Tira uma peça e devolve tudo o que caiu junto por falta de apoio. */
  tira(p) {
    const fora = (q) => this.mapa.delete(chave(q.vaga, camadaDe(q.tipo)));
    this.pecas.splice(this.pecas.indexOf(p), 1); fora(p);
    const firmes = new Set(this.pecas.filter((x) => x.tipo === 'fundacao'));
    for (let mudou = true; mudou;) {
      mudou = false;
      for (const x of this.pecas) if (!firmes.has(x) && this.apoiada(x.tipo, x.vaga, firmes)) { firmes.add(x); mudou = true; }
    }
    const caiu = this.pecas.filter((x) => !firmes.has(x));
    for (const q of caiu) fora(q);
    this.pecas = this.pecas.filter((x) => firmes.has(x));
    return caiu;
  }

  /** O giro que a peça teria sozinha: o lado de fora da parede (+z do modelo) virado para fora, a escada descendo
   *  para fora do assoalho, o telhado (que sobe para -z) subindo para o meio da casa, a empena subindo com ele. */
  natural(t, v) {
    const [i, j, a, l] = v;
    if (t === 'porta') return this.em(v, 'borda')?.giro ?? 0;
    if (t === 'empena') {
      for (const [ci, cj] of lados(v)) {
        const r = this.em([ci, cj, a, -1], 'telhado');
        if (!r) continue;
        const g = quarto(l === 0 ? 0 : 1); // +x do modelo aponta para +x (giro 0) ou -z (giro 1)
        const sobe = [[0, -1], [-1, 0], [0, 1], [1, 0]][r.giro], eixo = l === 0 ? [1, 0] : [0, -1], d = sobe[0] * eixo[0] + sobe[1] * eixo[1];
        if (d) return d > 0 ? g : quarto(g + 2);
      }
    }
    if (deBorda(t)) { const dentro = t === 'escada' ? !!this.chao(i, j, a) : this.baseDe(i, j, a); return l === 0 ? (dentro ? 2 : 0) : dentro ? 3 : 1; }
    if (t !== 'telhado') return 0;
    const tem = (di, dj) => !!(this.em([i + di, j + dj, a, -1], 'telhado') || this.baseDe(i + di, j + dj, a));
    for (const [g, di, dj] of [[0, 0, -1], [2, 0, 1], [1, -1, 0], [3, 1, 0]]) if (tem(di, dj) && !tem(-di, -dj)) return g;
    return 0;
  }
  baseDe(i, j, a) { for (let k = a; k >= 0; k--) if (this.chao(i, j, k)) return true; return false; }

  /** Quem está nesta célula está cercado de paredes, com as portas fechadas? Do segundo andar para cima, sempre. */
  fechada(i, j, a) {
    if (!this.chao(i, j, a)) return false;
    if (a > 0) return true;
    const vistas = new Set([i + ',' + j]), fila = [[i, j]];
    while (fila.length) {
      const c = fila.pop(), B = bordas(...c, a), V = vizinhas(...c);
      for (let k = 0; k < 4; k++) {
        const p = this.parede(B[k]), porta = p && p.tipo === 'parede_porta' ? this.em(B[k], 'porta') : null;
        if (p && (p.tipo !== 'parede_porta' || (porta && !porta.aberta))) continue;
        if (!this.chao(...V[k], a)) return false;
        const n = V[k].join(); if (!vistas.has(n)) { vistas.add(n); fila.push(V[k]); }
      }
    }
    return true;
  }

  /** Centro da vaga no espaço da casa. */
  static lugar([i, j, a, l]) { return [i * LADO - (l === 1 ? LADO / 2 : 0), a * ALTO, j * LADO - (l === 0 ? LADO / 2 : 0)]; }

  /** A melhor vaga para a peça perto do ponto mirado, ou null. */
  procura(t, x, y, z, alcance = 2.6) { // a escada se mira na beira do assoalho de onde ela desce
    const B = deBorda(t), meio = B && t !== 'escada' ? ALTO / 2 : 0, ci = Math.round(x / LADO), cj = Math.round(z / LADO), ca = Math.round((y - meio) / ALTO);
    let dm = alcance * alcance, melhor = null;
    for (let a = Math.max(0, ca - 1); a <= ca + 1; a++) for (let i = ci - 1; i <= ci + 2; i++) for (let j = cj - 1; j <= cj + 2; j++) for (let l = B ? 0 : -1; l <= (B ? 1 : -1); l++) {
      const v = [i, j, a, l], c = Casa.lugar(v), d = (c[0] - x) ** 2 + (c[1] + meio - y) ** 2 * 0.6 + (c[2] - z) ** 2;
      if (d < dm && this.cabe(t, v)) { dm = d; melhor = v; }
    }
    return melhor;
  }

  guarda() { return this.pecas.map((p) => [p.tipo, ...p.vaga, p.giro, p.aberta ? 1 : 0]); }
  static volta(lista) { const c = new Casa(); for (const [tipo, i, j, a, l, giro, aberta] of lista) c.junta({ tipo, vaga: [i, j, a, l], giro, aberta: !!aberta }); return c; }
}
