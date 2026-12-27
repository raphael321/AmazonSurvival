// Verificações de animação que servem para gente e para bicho. Só conta: recebe quadros, devolve números.
// quadro = { juntas: { nome: [x, y, z, w] }, pes: [{ pontos: [[x, y, z], ...], chao: [altura do chão em cada ponto] }] }, em metros.
// 'pontos' são pontos da sola presos ao osso do pé (calcanhar e bola, ou a borda da pata). dt em segundos.

const ang = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180) / Math.PI;
const vezes = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const inv = (a) => [-a[0], -a[1], -a[2], a[3]];
/** Giro de a para b como vetor (graus). */
function passo(a, b) {
  let q = vezes(b, inv(a)); if (q[3] < 0) q = q.map((v) => -v);
  const s = Math.hypot(q[0], q[1], q[2]), g = s < 1e-9 ? 0 : (2 * Math.atan2(s, q[3]) * 180) / Math.PI / s;
  return [q[0] * g, q[1] * g, q[2] * g];
}

/**
 * Pé deslizando: em cada apoio, quanto anda na horizontal o ponto da sola que está no chão.
 * Rolar do calcanhar para a ponta não conta: vale o ponto que menos anda entre os que encostam.
 * meio = o pior apoio sem os dois primeiros e os dois últimos quadros (o pé ainda chegando ou já saindo); pior = o apoio inteiro.
 * perto: até que altura (m) o ponto conta como encostado.
 */
export function deslize(quadros, { perto = 0.0025, afunda = 0.02, olha } = {}) {
  const apoios = []; let fundo = 0;
  for (let p = 0; p < quadros[0].pes.length; p++) {
    let soma = [];
    const junta = (l) => l.reduce((a, b) => a + b, 0) * 100;
    const fecha = () => { if (soma.length > 4) apoios.push({ pe: p, cm: junta(soma), meio: junta(soma.slice(2, -2)), quadros: soma.length }); soma = []; };
    for (let i = 1; i < quadros.length; i++) {
      const a = quadros[i - 1].pes[p], b = quadros[i].pes[p]; let menor = Infinity;
      b.pontos.forEach((q, k) => {
        fundo = Math.max(fundo, b.chao[k] - q[1]);
        const la = a.pontos[k][1] - a.chao[k], lb = q[1] - b.chao[k];
        if (la < perto && lb < perto && lb > -afunda) menor = Math.min(menor, Math.hypot(q[0] - a.pontos[k][0], q[2] - a.pontos[k][2]));
      });
      if (menor < Infinity) { soma.push(menor); if (olha) olha(p, i, menor * 100); } else fecha();
    }
    fecha();
  }
  const cm = apoios.map((a) => a.cm).sort((x, y) => x - y);
  return { apoios: cm.length, meio: Math.max(0, ...apoios.map((a) => a.meio)), pior: cm[cm.length - 1] ?? 0, fundo: fundo * 100 };
}

/** Tranco: maior giro de uma junta em 1/60 s e maior mudança desse giro de um quadro para o outro (graus). */
export function tranco(quadros, dt) {
  const r = {}, k = 1 / 60 / dt;
  for (const n of Object.keys(quadros[0].juntas)) {
    let vel = 0, muda = 0, onde = 0, ant = null;
    for (let i = 1; i < quadros.length; i++) {
      const w = passo(quadros[i - 1].juntas[n], quadros[i].juntas[n]).map((v) => v * k);
      vel = Math.max(vel, Math.hypot(...w));
      if (ant) { const d = Math.hypot(w[0] - ant[0], w[1] - ant[1], w[2] - ant[2]) * k; if (d > muda) { muda = d; onde = i; } }
      ant = w;
    }
    r[n] = { vel, muda, onde };
  }
  return r;
}

/** Emenda do ciclo: diferença entre a pose no começo de um ciclo e no começo do seguinte, e o salto de velocidade ali. */
export function emenda(quadros, porCiclo) {
  let pose = 0, velo = 0, junta = '';
  for (const n of Object.keys(quadros[0].juntas)) for (let i = 1; i + porCiclo < quadros.length; i += porCiclo) {
    const a = quadros[i].juntas[n], b = quadros[i + porCiclo].juntas[n], g = ang(a, b);
    if (g > pose) { pose = g; junta = n; }
    const va = passo(quadros[i - 1].juntas[n], a), vb = passo(quadros[i + porCiclo - 1].juntas[n], b);
    velo = Math.max(velo, Math.hypot(va[0] - vb[0], va[1] - vb[1], va[2] - vb[2]));
  }
  return { pose, velo, junta };
}
