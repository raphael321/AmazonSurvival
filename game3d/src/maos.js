import * as THREE from 'three';
import { casca, cuia, fruta, lenha, naco, noEspeto, peixeSolto } from './comidas.js';

// O que a pessoa tem nas mãos quando não é arma, e a arma guardada no corpo enquanto as mãos trabalham:
// facão e espada vão para a cintura, o resto para as costas. A mão vai até lá buscar (gestos-vida.js).

const { Vector3: V } = THREE, _q = new THREE.Quaternion();
export const GUARDA = 0.34; // segundos até a mão chegar ao coldre; o mesmo no fim, para sacar
// onde a arma fica, no corpo em pé (m): osso, ponto da pega, para onde vai a lâmina, para onde vai o gume
const COLDRE = {
  facao: ['Hips', [0.19, 1.02, 0.05], [0.05, -0.92, -0.38], [0, 0.38, -0.92]],
  espada: ['Hips', [0.19, 1.03, 0.07], [0.05, -0.86, -0.5], [0, 0.5, -0.86]],
  machado: ['Spine2', [-0.12, 1.43, -0.165], [0.3, -0.95, 0], [0.95, 0.3, 0]],
  lanca: ['Spine2', [0.07, 0.98, -0.165], [-0.28, 0.96, 0], [-0.96, -0.28, 0]],
  picareta: ['Spine2', [-0.12, 1.40, -0.165], [0.3, -0.95, 0], [0.95, 0.3, 0]],
  arco: ['Spine2', [0.02, 1.28, -0.185], [-0.4, 0.92, 0], [0, 0, 1]],
};

const NA_SELA = [[0.38, -0.52, -0.76], [0, 0.83, -0.56]]; // montado, a lâmina da cintura vai deitada por fora da anca do bicho, em vez de entrar nela
const NA_CANOA = [[-0.16, 0.02, -0.98], [0, -1, -0.02]]; // sentado no banco, deitada para trás por cima dele

export class Maos {
  /** pessoa: PersonMesh recém-montada, com o corpo em pé e as matrizes em dia. */
  constructor(pessoa, raiz) {
    this.pessoa = pessoa; this.coldre = {}; this.coisas = {};
    const inv = raiz.matrixWorld.clone().invert(), m = new THREE.Matrix4(), x = new V();
    for (const [n, [osso, p, dir, gume]] of Object.entries(COLDRE)) {
      const o = pessoa.armas[n].clone(), y = new V(...dir).normalize(), z = new V(...gume), b = raiz.getObjectByName(osso);
      z.addScaledVector(y, -z.dot(y)).normalize();
      o.traverse((c) => { c.frustumCulled = false; });
      // do espaço do corpo para o do osso
      m.makeBasis(x.crossVectors(y, z), y, z).setPosition(...p).premultiply(new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld).invert());
      m.decompose(o.position, o.quaternion, o.scale); o.visible = false;
      if (osso === 'Hips') {
        const deita = ([d, g]) => { const Y = new V(...d).normalize(), Z = new V(...g); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(x.crossVectors(Y, Z), Y, Z).premultiply(new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld).invert())); };
        Object.assign(o.userData, { pe: o.quaternion.clone(), sela: deita(NA_SELA), canoa: deita(NA_CANOA) });
      }
      b.add(o); this.coldre[n] = o;
    }
    this.pega = { d: raiz.getObjectByName('pega_d'), e: raiz.getObjectByName('pega_e') };
    for (const [n, faz] of Object.entries({ carne: () => noEspeto('carne'), peixe: () => noEspeto('peixe'), naco, peixeSolto, camucamu: () => fruta('camucamu'), castanha: () => fruta('castanha'), casca, cuia, lenha })) {
      const o = faz(); o.visible = false; this.pega.d.add(o); this.coisas[n] = o;
    }
  }

  /** Mostra o que o gesto do momento segura. Devolve true se a arma não está na mão. */
  atualiza(p) {
    const a = p.attack, G = a && a.golpe, livre = !!(G && G.livre), arma = p.weapon || 'facao';
    const fora = livre && a.t > G.guardou && a.t < G.saca; // entre guardar e sacar
    for (const n in this.coldre) this.coldre[n].visible = (fora || !!p.monta?.pose || !!p.escalada || !!p.salta?.corda) && n === arma && !p.semArma;
    const c = this.coldre[arma]; if (c?.userData.sela) c.quaternion.slerpQuaternions(c.userData.pe, p.monta?.pose?.canoa ? c.userData.canoa : c.userData.sela, p.monta?.pose ? THREE.MathUtils.smoothstep(p.monta.pose.u, ...(p.monta.pose.canoa ? [0.12, 0.42] : [0.3, 0.8])) : 0);
    for (const n in this.coisas) {
      const o = this.coisas[n], s = G && (a.segura || G.segura)?.find((q) => q.o === n && a.t >= q.de && a.t < q.ate);
      o.visible = !!s;
      if (!s) continue;
      if (o.parent !== this.pega[s.mao || 'd']) this.pega[s.mao || 'd'].add(o);
      o.position.set(...(s.em || [0, 0, 0])); o.rotation.set(...(s.gira || [0, 0, 0]));
      if (s.reta) { o.parent.updateWorldMatrix(true, false); o.quaternion.copy(o.parent.getWorldQuaternion(_q).invert()); } // cuia com água: a borda fica sempre para cima
      let etapa = 0; for (const m of s.mordidas || []) if (a.t >= m) etapa++;
      o.poe(s.assado || 0, etapa);
      if (n === 'cuia') { const k = s.enche ? THREE.MathUtils.smoothstep(a.t, ...s.enche) : s.bebe ? 1 - 0.95 * THREE.MathUtils.smoothstep(a.t, ...s.bebe) : s.cheia || 0; o.agua(k * 0.9, s.tipo); }
    }
    return livre && !(a.t <= G.guardou || a.t >= G.saca);
  }
}
