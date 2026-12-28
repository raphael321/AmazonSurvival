// Segura 60 FPS sozinho: mede o tempo dos quadros e ajusta a resolução interna e, se precisar,
// a distância do detalhe máximo. Sobe de volta quando há folga; se a subida derrubar o FPS,
// demora cada vez mais para tentar de novo (não fica oscilando).
// Só baixa a resolução quando é a placa que segura o quadro. Medido: com o código em 13 ms e a placa em 9, baixar
// até 921 x 518 borrava tudo e não rendia nada. O tempo da placa vem da consulta do WebGL (inicio/fim em volta
// do desenho); onde ela não existe, a descida que não rende é desfeita.
const NIVEIS = [
  { res: 0.6, detalhe: 0.65 }, { res: 0.7, detalhe: 0.75 }, { res: 0.8, detalhe: 0.85 }, { res: 0.9, detalhe: 1 },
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
    this.gl = renderer.getContext();
    this.rel = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.fila = []; this.placa = []; this.aoMedir = null;
    this.aplica();
  }

  inicio() {
    this.aberta = this.rel && this.fila.length < 8 ? this.gl.createQuery() : null;
    if (this.aberta) this.gl.beginQuery(this.rel.TIME_ELAPSED_EXT, this.aberta);
  }

  fim() {
    const gl = this.gl;
    if (this.aberta) { gl.endQuery(this.rel.TIME_ELAPSED_EXT); this.fila.push(this.aberta); this.aberta = null; }
    while (this.fila.length && gl.getQueryParameter(this.fila[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = this.fila.shift(), v = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      if (!gl.getParameter(this.rel.GPU_DISJOINT_EXT) && v > 0) { this.placa.push(v); this.aoMedir?.(v); }
      gl.deleteQuery(q);
    }
  }

  get detalhe() { return NIVEIS[this.n].detalhe; }

  aplica() { this.renderer.setPixelRatio(NIVEIS[this.n].res); }

  mede(ms) {
    if (!this.auto || ms <= 0 || ms > 250 || document.hidden) return; // aba parada ou engasgo isolado
    this.t += ms; this.q++;
    if (this.t < 1000) return;
    const fps = (this.q * 1000) / this.t, quadro = 1000 / this.alvo, L = this.placa.sort((a, b) => a - b), placa = L.length > 5 ? L[L.length >> 1] : 0;
    this.placa = [];
    this.t = this.q = 0;
    this.subiu -= 1;
    // sem o relógio da placa: a última descida rendeu? Se não, volta e só tenta de novo bem depois
    if (this.prova && --this.prova.falta <= 0) {
      const { fps: antes, n } = this.prova; this.prova = null;
      if (fps < antes * 1.05) { this.n = n; this.travada = 90; this.aplica(); return; }
    }
    this.travada = Math.max(0, (this.travada || 0) - 1);
    const daPlaca = placa ? placa > quadro * 0.8 : !this.travada;
    const cabe = placa && this.n < this.max && placa * (NIVEIS[this.n + 1].res / NIVEIS[this.n].res) ** 2 < quadro * 0.75;
    if (fps < this.alvo * 0.93 && daPlaca) {
      this.bom = 0;
      if (this.n > 0) {
        if (this.subiu > 0) this.espera = Math.min(60, this.espera * 2); // a última subida não coube
        if (!placa && !this.prova) this.prova = { fps, n: this.n, falta: 3 };
        this.n--;
        this.aplica();
      }
    } else if ((cabe || fps > this.alvo * 0.975) && this.n < this.max && ++this.bom >= this.espera) {
      this.bom = 0; this.subiu = 4; this.n++;
      this.aplica();
    }
  }
}
