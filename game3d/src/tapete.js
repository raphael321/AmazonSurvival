import * as THREE from 'three';

// Tapete de coisas miúdas presas ao mundo (capim, folhas caídas, brotos): uma malha instanciada só,
// dividida em vagas. Cada célula perto do personagem ocupa uma vaga; quem sai do raio devolve a sua.
export class Tapete {
  constructor(scene, { geo, mat, cel, porCel, raioMax }) {
    this.cel = cel;
    this.porCel = porCel;
    const vagas = Math.ceil(((raioMax + cel) * 2 / cel + 1) ** 2 * 0.86);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', geo.attributes.position);
    if (geo.attributes.uv) g.setAttribute('uv', geo.attributes.uv);
    g.setIndex(geo.index);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(vagas * porCel * 4), 4); // x, y, z, giro
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(vagas * porCel * 4), 4); // tamanho (0 = vazio) e mais 3
    for (const at of [this.a, this.b]) at.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', this.a);
    g.setAttribute('aB', this.b);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this.vagas = vagas;
    this.reset();
  }

  reset() {
    this.b.array.fill(0);
    this.b.needsUpdate = true;
    this.cells = new Map(); // "ci,cj" -> vaga (-1 = célula sem nada)
    this.free = [...Array(this.vagas).keys()].reverse();
    this.mesh.geometry.instanceCount = 0;
  }

  limpa(vaga) {
    const n = this.porCel * 4, o = vaga * n;
    this.b.array.fill(0, o, o + n);
    this.b.addUpdateRange(o, n);
    this.b.needsUpdate = true;
  }

  // preenche(ci, cj, põe) chama põe(x, y, z, giro, tamanho, p, q, r) para cada peça
  update(px, py, raio, budgetMs, preenche) {
    const C = this.cel, R = raio + C, lim = Math.ceil(R / C), c0 = Math.floor(px / C), c1 = Math.floor(py / C);
    const dist = (i, j) => Math.hypot((i + 0.5) * C - px, (j + 0.5) * C - py);
    for (const [k, vaga] of this.cells) {
      const v = k.indexOf(',');
      if (dist(+k.slice(0, v), +k.slice(v + 1)) < R) continue;
      if (vaga >= 0) { this.limpa(vaga); this.free.push(vaga); }
      this.cells.delete(k);
    }
    const want = [];
    for (let j = c1 - lim; j <= c1 + lim; j++)
      for (let i = c0 - lim; i <= c0 + lim; i++) { const d = dist(i, j); if (d < R && !this.cells.has(i + ',' + j)) want.push([i, j, d]); }
    this.fila = want.length;
    if (want.length) {
      want.sort((a, b) => a[2] - b[2]);
      this.free.sort((a, b) => b - a); // sempre a menor vaga livre
      const t0 = performance.now(), A = this.a.array, B = this.b.array, n = this.porCel * 4;
      for (const [i, j] of want) {
        if (!this.free.length || performance.now() - t0 > budgetMs) break;
        const vaga = this.free[this.free.length - 1], ini = vaga * n;
        let o = ini;
        B.fill(0, ini, ini + n);
        preenche(i, j, (x, y, z, giro, tam, p, q, r) => {
          if (o >= ini + n) return;
          A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = giro;
          B[o] = tam; B[o + 1] = p; B[o + 2] = q; B[o + 3] = r;
          o += 4;
        });
        // célula sem nada (água, praia) não ocupa vaga nem custa vértices
        if (o === ini) { this.cells.set(i + ',' + j, -1); continue; }
        this.free.pop();
        this.cells.set(i + ',' + j, vaga);
        for (const at of [this.a, this.b]) { at.addUpdateRange(ini, n); at.needsUpdate = true; }
      }
    }
    let max = -1;
    for (const s of this.cells.values()) if (s > max) max = s;
    this.mesh.geometry.instanceCount = (max + 1) * this.porCel;
  }
}
