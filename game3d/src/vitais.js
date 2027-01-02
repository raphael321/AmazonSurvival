// Fome, sede, cansaço e febre: só contas, sem three e sem página (teste: tools/estudio/vitais.mjs).
// Base: unity/.../Nucleo/Sobrevivencia.cs. Um dia do jogo dura uns 39 minutos.
//
// Tudo vai de 0 (péssimo) a 100 (ótimo), menos a febre, que é o contrário.
//   folego    gasta correndo e nadando, volta em segundos. O teto dele é o descanso.
//   descanso  gasta ao longo do dia e só volta sentado perto do fogo ou dormindo.
//   germes    água crua, carne crua e frio com roupa molhada somam; ao passar de 1, a pessoa adoece.

const preso = (v, a = 0, b = 100) => (v < a ? a : v > b ? b : v);
const FOME = 4 / 60, SEDE = 6 / 60, CANSA = 3.2 / 60; // por segundo, em passo normal

/** O que cada coisa faz ao ser comida ou bebida. germes: risco de adoecer. */
export const EFEITOS = {
  camucamu: { fome: 5, sede: 6, vida: 2 },
  castanha: { fome: 12, sede: -2 },
  carne_crua: { fome: 8, germes: 0.6 },
  carne_assada: { fome: 32, sede: -4, vida: 8 },
  peixe_cru: { fome: 7, germes: 0.35 },
  peixe_assado: { fome: 26, vida: 10 },
  agua_barrenta: { sede: 24, germes: 0.24 },
  agua_clara: { sede: 24, germes: 0.12 },
  agua_fervida: { sede: 45 },
  cha: { sede: 35, cura: true },
};

export class Vitais {
  constructor() {
    this.fome = 82; this.sede = 74; this.descanso = 100; this.folego = 100; this.febre = 0;
    this.germes = 0; this.doente = 0; this.cha = 0; this.exausto = false; this.frio = 0;
    this.avisos = []; // textos para a tela, na ordem
    this.avisou = {}; this.repete = { sede: 0, fome: 0 };
  }

  get teto() { return preso(35 + 0.65 * this.descanso - 0.35 * this.febre, 15); }
  get podeCorrer() { return !this.exausto; }
  /** 0 a 1: quanto o corpo mostra que está mal (ombros caídos, passo lento). */
  get abatido() { return Math.min(1, Math.max(0, (this.febre - 25) / 60, (22 - this.descanso) / 22, (12 - this.fome) / 12, (12 - this.sede) / 12)); }
  get ritmo() { return 1 - 0.22 * this.abatido; }

  /** a: { corre, nada, parado, molhado (0 a 1), noite (0 a 1), chuva (0 a 1), fogo (perto do fogo), senta }. Devolve quanto a vida muda. */
  passa(dt, a = {}) {
    const esforco = a.corre || a.nada || a.sobe ? 1.8 : a.senta ? 0.6 : 1, quente = 1 + this.febre / 100;
    this.fome = preso(this.fome - FOME * esforco * dt);
    this.sede = preso(this.sede - SEDE * esforco * quente * (a.noite > 0.5 ? 0.7 : 1.1) * dt);
    this.descanso = preso(this.descanso + (a.senta ? (a.fogo ? 1.5 : 0.7) : -CANSA * esforco * (a.noite > 0.5 ? 1.5 : 1)) * dt);
    const seco = this.fome > 0 && this.sede > 0 ? 1 : 0.5;
    this.folego = Math.min(this.teto, preso(this.folego + (a.corre ? -5.5 : a.sobe ? -3.2 : a.nada ? -1.6 : (a.parado ? 15 : 9) * seco) * dt));
    if (this.folego <= 0.5) this.exausto = true; else if (this.folego > Math.min(28, this.teto * 0.8)) this.exausto = false;
    this.adoece(dt, a);
    let vida = 0;
    if (this.fome <= 0) vida -= 0.5;
    if (this.sede <= 0) vida -= 0.9;
    if (this.febre > 75) vida -= 0.4;
    if (!vida && this.fome > 20 && this.sede > 20 && this.febre < 45) vida = a.senta ? 2.4 : 1.1;
    this.avisa(dt);
    return vida * dt;
  }

  adoece(dt, a) {
    // roupa molhada de noite ou na chuva, longe do fogo, esfria o corpo em uns três minutos
    const gela = a.molhado > 0.3 && !a.fogo && !a.nada && Math.max(a.noite || 0, a.chuva || 0) > 0.4;
    this.frio = preso(this.frio + (gela ? dt / 180 : -dt / (a.fogo ? 15 : 60)), 0, 1);
    if (this.frio >= 1) this.germes += dt / 90;
    this.germes = Math.max(0, this.germes - dt / 900);
    if (this.germes >= 1 && !this.doente) { this.doente = 420; this.germes = 0; }
    this.cha = Math.max(0, this.cha - dt);
    if (this.doente > 0) this.doente = Math.max(0, this.doente - dt * (a.senta ? 4 : 1) * (this.sede > 40 ? 1 : 0.6));
    const sobe = this.doente > 0 && !this.cha ? 0.45 : this.cha ? -0.9 : -0.35;
    this.febre = preso(this.febre + sobe * dt * (sobe > 0 && a.senta ? 0.3 : 1), 0, this.sede < 15 ? 100 : 85);
  }

  /** sorte: 0 a 1; muda um pouco o risco para não dar para contar os goles. parte: fração (uma mordida, um gole). */
  toma(efeito, sorte = 0.5, parte = 1) {
    const E = EFEITOS[efeito];
    if (!E) return 0;
    this.fome = preso(this.fome + parte * (E.fome || 0)); this.sede = preso(this.sede + parte * (E.sede || 0));
    if (E.germes) this.germes += parte * E.germes * (0.6 + 0.8 * sorte);
    if (E.cura) { this.cha = 110; this.doente *= 0.25; this.germes = 0; }
    return parte * (E.vida || 0);
  }

  /** parte: quanto da noite se dormiu, de 0 a 1. */
  dorme(parte = 1) { this.descanso = Math.min(100, this.descanso + 100 * parte); this.folego = this.teto; this.fome = preso(this.fome - 16 * parte, 8); this.sede = preso(this.sede - 20 * parte, 8); this.doente *= 1 - 0.6 * parte; this.febre *= 1 - 0.6 * parte; this.frio = 0; }
  desmaia() { this.fome = Math.max(this.fome, 40); this.sede = Math.max(this.sede, 40); this.descanso = Math.max(this.descanso, 45); this.febre = Math.min(this.febre, 45); this.folego = this.teto; this.exausto = false; this.frio = 0; }

  // cada aviso sai uma vez ao cruzar a linha, e só volta depois de melhorar bem
  avisa(dt = 0) {
    for (const [k, ruim, texto] of [['fome', this.fome < 22, 'Você está com fome'], ['sede', this.sede < 22, 'Você está com sede'], ['descanso', this.descanso < 18, 'Você está exausto. Descanse perto do fogo'], ['febre', this.febre > 18, 'Você está com febre. Descanse, beba água limpa ou chá de casca de ipê'], ['frio', this.frio > 0.6, 'Roupa molhada: chegue perto do fogo']]) {
      if (ruim && !this.avisou[k]) { this.avisou[k] = true; this.avisos.push(texto); }
      const bom = { fome: this.fome > 40, sede: this.sede > 40, descanso: this.descanso > 40, febre: this.febre < 3, frio: this.frio < 0.2 }[k];
      if (bom) this.avisou[k] = false;
    }
    // no zero a vida começa a cair: diz por quê, e repete enquanto durar
    for (const [k, texto] of [['sede', 'A sede está tirando a sua vida. Beba água agora'], ['fome', 'A fome está tirando a sua vida. Coma alguma coisa']]) {
      if (this[k] > 0) this.repete[k] = 0;
      else if ((this.repete[k] -= dt) <= 0) { this.repete[k] = 30; this.avisos.push(texto); }
    }
  }

  guarda() { const { fome, sede, descanso, folego, febre, germes, doente, cha, frio } = this; return { fome, sede, descanso, folego, febre, germes, doente, cha, frio }; }
  volta(o) { for (const k in this.guarda()) if (Number.isFinite(o?.[k])) this[k] = o[k]; }
}
