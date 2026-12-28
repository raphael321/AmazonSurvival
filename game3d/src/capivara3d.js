import { loadGlb } from './assets.js';
import { RigBody } from './rigs.js';
import { ouveTrovao } from './tempo-bicho.js';

// Corpo da capivara: o modelo com ossos segue a lógica da Capybara (game/src/entities/capybara.js).
export const SP = { length: 60, tinta: [0.42, 0.4, 0.37], walk: 38, run: 200, galopa: true, onda: 20, pasta: 1.1, pelo: { compr: 1.05, fio: 0.24, cai: 1.0 }, pele: { tam: 3.2, forca: 0.45, rugas: 0.45 } };

export class CapybaraMesh {
  constructor(scene, base = '') {
    // trovão assusta quem ainda é arisca; a domada só encolhe
    ouveTrovao(({ forca = 0.5 }) => { const c = this.c; if (c && !c.tamed && forca > 0.35) c.scare(c.x + Math.random() - 0.5, c.y + Math.random() - 0.5, 1.6); });
    this.d = { sp: SP, id: 0, scale: 1, rest: 0, swim: 0, t: 0, timer: 0, proprioZ: true };
    loadGlb(base, 'assets/bicho-capivara.glb').then((g) => { this.body = new RigBody(scene, g, SP); }).catch((e) => console.error('capivara não carregou', e));
  }

  update(c, world, dt) {
    this.c = c;
    if (!this.body) return;
    const d = this.d;
    Object.assign(d, { x: c.x, y: c.y, z: c.z, a: c.angle, speed: Math.hypot(c.vx, c.vy), t: d.t + dt, state: c.graze > 0.5 ? 'eat' : 'idle' });
    this.body.update(d, world, true, dt);
  }
}
