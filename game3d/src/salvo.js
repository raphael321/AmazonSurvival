// Progresso guardado no navegador, um por mundo (semente). Só dados simples; quem sabe o que guardar são as partes.
const CHAVE = (semente) => 'amazon-survival-3d:jogo:v1:' + semente;
export function abreSalvo(semente) { try { return JSON.parse(localStorage.getItem(CHAVE(semente))) || null; } catch { return null; } }
/** partes(): devolve o objeto a guardar, ou null se nada mudou. */
export class Salvo {
  constructor(semente, partes) {
    this.partes = partes; this.semente = semente; this.t = 0;
    addEventListener('pagehide', () => this.grava());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.grava(); });
  }
  grava() { const d = this.partes(); if (!d) return; try { localStorage.setItem(CHAVE(this.semente), JSON.stringify(d)); } catch { /* sem armazenamento: o jogo segue sem salvar */ } }
  update(dt) { if ((this.t += dt) > 8) { this.t = 0; this.grava(); } }
}
