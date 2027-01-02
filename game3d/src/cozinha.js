import * as THREE from 'three';
import { cuia, noEspeto } from './comidas.js';

// Espetos em volta do fogo e a cuia na brasa. O que está no fogo muda de cor aos poucos e passa do ponto se ninguém tirar.

export const PONTO = 22, PASSA = 48, FERVE = 24, VAGAS = 4;

export class Cozinha {
  constructor(scene, fogo) {
    this.scene = scene; this.fogo = fogo; this.noFogo = []; // { id, g, ang, t }
    this.reserva = { carne: [], peixe: [] }; // malhas prontas desde a abertura
    for (const id in this.reserva) for (let i = 0; i < VAGAS; i++) { const g = noEspeto(id); g.scale.setScalar(48); g.visible = false; scene.add(g); this.reserva[id].push(g); }
    this.cuia = cuia(); this.cuia.scale.setScalar(48); scene.add(this.cuia); this.cuia.visible = false;
    this.panela = null; // { ang, t, nivel, tipo, casca }
  }

  /** Quanto assou: 0 cru, 1 no ponto, 2 carvão. */
  static assa(t) { return t < PONTO ? t / PONTO : t < PASSA ? 1 + (0.25 * (t - PONTO)) / (PASSA - PONTO) : Math.min(2, 1.25 + (t - PASSA) / 12); }
  estado(e) { return e.t < PONTO ? 'cru' : e.t < PASSA ? 'pronto' : 'queimado'; }

  livre(ang, F) { // ângulo livre mais perto de quem chega; nada se o fogo está cheio
    if (this.noFogo.length >= VAGAS) return null; // quatro espetos ao todo: é o que há de malha pronta
    const usado = [...this.noFogo, ...(this.panela ? [this.panela] : [])].filter((e) => e.F === F).map((e) => e.ang);
    for (const d of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4, 3]) if (usado.every((u) => Math.abs(Math.atan2(Math.sin(u - ang - d), Math.cos(u - ang - d))) > 0.5)) return ang + d;
    return null;
  }

  /** Finca o espeto exatamente onde a mão o deixou. */
  finca(id, ang, F, malhaDaMao) {
    const e = { id, ang, F, t: 0, g: this.reserva[id].pop() };
    malhaDaMao.updateWorldMatrix(true, false); malhaDaMao.matrixWorld.decompose(e.g.position, e.g.quaternion, e.g.scale);
    e.g.visible = true; e.g.poe(0); this.noFogo.push(e); return e;
  }
  tira(e) { if (!this.noFogo.includes(e)) return; e.g.visible = false; this.reserva[e.id].push(e.g); this.noFogo = this.noFogo.filter((x) => x !== e); }

  poePanela(p, ponto) { this.panela = { t: 0, ...p }; this.cuia.position.copy(ponto); this.cuia.quaternion.identity(); this.cuia.visible = true; this.cuia.agua(p.nivel * 0.9, p.tipo); }
  tiraPanela() { const p = this.panela; this.panela = null; this.cuia.visible = false; return p; }

  update(dt, tempo) {
    const k = 0.35 + 0.65 * (this.fogo.vivo ?? 1); // fogo molhado de chuva demora mais
    for (const e of this.noFogo) { e.t += dt * k; e.g.poe(Cozinha.assa(e.t)); }
    const p = this.panela;
    if (p && p.nivel > 0) {
      const antes = p.t; p.t += dt * k;
      if (antes < FERVE && p.t >= FERVE) p.tipo = p.casca ? 'cha' : 'fervida';
      const f = THREE.MathUtils.smoothstep(p.t, FERVE * 0.6, FERVE);
      this.cuia.agua(p.nivel * 0.9 + 0.012 * f * Math.sin(tempo * 21), p.tipo); this.cuia.ferve(f * tempo * 2);
    }
  }
}
