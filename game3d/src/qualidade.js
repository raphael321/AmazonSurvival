// Segura 60 FPS sozinho: mede o tempo dos quadros e ajusta a resolução interna e, se precisar,
// a distância do detalhe máximo. Sobe de volta quando há folga; se a subida derrubar o FPS,
// demora cada vez mais para tentar de novo (não fica oscilando).
const NIVEIS = [
  { res: 0.6, detalhe: 0.5 }, { res: 0.7, detalhe: 0.6 }, { res: 0.8, detalhe: 0.75 }, { res: 0.9, detalhe: 0.9 },
  { res: 1, detalhe: 1 }, { res: 1.25, detalhe: 1 }, { res: 1.5, detalhe: 1 },
];
export class Qualidade {
  constructor(renderer, alvo = 60) {
    this.renderer = renderer;
    this.alvo = alvo;
    this.auto = true;
    this.max = NIVEIS.length - 1;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    while (this.max > 4 && NIVEIS[this.max].res > dpr + 0.01) this.max--;
    this.n = Math.min(4, this.max);
    this.t = 0; this.q = 0; this.bom = 0; this.espera = 5; this.subiu = 0;
    this.aplica();
  }

  get detalhe() { return NIVEIS[this.n].detalhe; }

  aplica() { this.renderer.setPixelRatio(NIVEIS[this.n].res); }

  mede(ms) {
    if (!this.auto || ms <= 0 || ms > 250 || document.hidden) return; // aba parada ou engasgo isolado
    this.t += ms; this.q++;
    if (this.t < 1000) return;
    const fps = (this.q * 1000) / this.t;
    this.t = this.q = 0;
    this.subiu -= 1;
    if (fps < this.alvo * 0.93) {
      this.bom = 0;
      if (this.n > 0) {
        if (this.subiu > 0) this.espera = Math.min(60, this.espera * 2); // a última subida não coube
        this.n--;
        this.aplica();
      }
    } else if (fps > this.alvo * 0.975 && this.n < this.max && ++this.bom >= this.espera) {
      this.bom = 0; this.subiu = 4; this.n++;
      this.aplica();
    }
  }
}
