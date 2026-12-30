// O nível do rio. A Amazônia tem um ano de duas metades: na cheia a água sobe e entra na várzea; na seca ela desce,
// aparecem as praias e os igarapés viram um fio. Todo o jogo pergunta a altura da água aqui; o relevo não muda,
// então nenhuma planta, pedra ou construção some por causa do rio.
//
// field.H(x, y) = altura do chão (fixa) · field.A(x, y) = altura do chão contada a partir da água de agora
export const CHEIA = 26, SECA = -27; // quanto o rio sobe e desce em volta do nível em que o mapa foi feito (55 cm)
export const HORAS = 72; // horas do jogo de uma cheia à outra: três dias

/** Mapa do fundo que o shader da água lê: guarda alturas de topo até topo - faixa, em 0 a 1. */
export const MAPA = { topo: CHEIA + 7, faixa: 100 };

/** z: altura da água agora. u: a mesma, para os shaders. */
export const RIO = { z: 0, u: { value: 0 } };
/** Fogueira com a água por cima da lenha. */
export const alagada = (f) => f.z + 5 < RIO.z;
export const poeNivel = (z) => { RIO.z = RIO.u.value = z; };

const TAU = Math.PI * 2, MEIO = (CHEIA + SECA) / 2, AMP = (CHEIA - SECA) / 2, INICIO = Math.asin(-MEIO / AMP);
/** Altura da água na hora t do ano do rio (0 = meio da enchente, quando o jogo começa). */
export const nivelNa = (t) => MEIO + AMP * Math.sin(INICIO + (t / HORAS) * TAU);

export const FASES = { enchente: 'O rio está subindo', cheia: 'O rio está cheio', vazante: 'O rio está baixando', seca: 'O rio está seco' };

/** O ano do rio. Anda com o relógio do jogo: dormir também faz a água subir ou descer. */
export class AnoDoRio {
  /** hora(): hora do dia (0 a 24). avisa(texto, cor, segundos). perto(): o jogador está perto da água? */
  constructor({ hora, avisa = () => {}, perto = () => true }) {
    Object.assign(this, { hora, avisa, perto, t: 0, antes: null, fase: null, preso: null });
  }

  /** 0 no auge da cheia, 1 no auge da seca. */
  get estiagem() { return (CHEIA - RIO.z) / (CHEIA - SECA); }

  /** Para onde a água vai: enchente, cheia, vazante ou seca. */
  get faseAgora() {
    const s = Math.sin(INICIO + (this.t / HORAS) * TAU), sobe = Math.cos(INICIO + (this.t / HORAS) * TAU) > 0;
    return s > 0.86 ? 'cheia' : s < -0.86 ? 'seca' : sobe ? 'enchente' : 'vazante';
  }

  update() {
    const h = this.hora();
    if (this.antes !== null) { const d = (h - this.antes + 24) % 24; if (d < 12) this.t = (this.t + d) % HORAS; } // relógio que voltou (painel, fotos) não conta
    this.antes = h;
    poeNivel(this.preso ?? nivelNa(this.t));
    const f = this.faseAgora;
    if (this.fase === null) this.fase = f;
    else if (f !== this.fase && this.perto()) { this.fase = f; this.avisa(FASES[f], '#9fc8d8', 4); }
  }

  guarda() { return { t: Math.round(this.t * 100) / 100 }; }
  volta(d) { if (Number.isFinite(d.t)) { this.t = ((d.t % HORAS) + HORAS) % HORAS; this.antes = null; this.fase = null; poeNivel(this.preso ?? nivelNa(this.t)); } }
}
