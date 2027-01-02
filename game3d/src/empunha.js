// Arma na mão sem atravessar o corpo. Roda depois da marcha, com a pose do quadro já nos ossos.
// 1) Fora do golpe, leva a lâmina para a guarda: ponta à frente, aberta para o lado de fora e baixa quando parado.
// 2) Em qualquer pose, golpe incluído, afasta a lâmina do tronco, da cabeça, das coxas e do outro braço.
// Antebraço (gira a palma) e punho acompanham com inércia, para não dar tranco; a pega na mão completa o que faltar.
import * as THREE from 'three';

const V = THREE.Vector3, Q = THREE.Quaternion, G = Math.PI / 180, { clamp, lerp } = THREE.MathUtils;
const FOLGA = 0.035; // ar entre a lâmina e a roupa (m)
// cápsulas do corpo: osso, osso seguinte (ou altura acima dele) e raio medido na malha vestida
const CORPO = [['Hips', 'Spine1', 0.155], ['Spine1', 'Neck', 0.17], ['Neck', 'Head', 0.075], ['Head', 0.16, 0.105], ['LeftUpLeg', 'LeftLeg', 0.107], ['RightUpLeg', 'RightLeg', 0.107], ['LeftLeg', 'LeftFoot', 0.076], ['RightLeg', 'RightFoot', 0.076]];
const OUTRO = [['Arm', 'ForeArm', 0.068], ['ForeArm', 'Hand', 0.045], ['Hand', 0, 0.045]];
const LAMINA = { facao: [-0.07, 0.57], machado: [-0.12, 0.62], picareta: [-0.12, 0.6], espada: [-0.13, 0.82], arco: [-0.75, 0.75], lanca: [-0.62, 1.38], tocha: [-0.1, 0.5] }; // trecho no eixo do cabo, a partir da mão (m)
const TORCE = 65 * G, PUNHO = 38 * G, RITMO = 7; // quanto antebraço e punho cedem e a pressa deles (1/s)

const pondo = new V(), ea = new V(), eb = new V(), dir = new V(), quer = new V(), t1 = new V(), t2 = new V(), n1 = new V(), n2 = new V();
const q1 = new Q(), q2 = new Q(), q3 = new Q(), inv = new THREE.Matrix4(), UM = new Q(), Y = new V(0, 1, 0);

// pontos mais próximos entre os segmentos p+d·s (s de 0 a 1) e a–b
function perto(p, d, a, b, A, B) {
  const e = t1.subVectors(b, a), r = t2.subVectors(p, a), dd = d.lengthSq(), ee = e.lengthSq(), f = e.dot(r), c = d.dot(r);
  let s = 0, t = 0;
  if (ee < 1e-8) s = clamp(-c / dd, 0, 1);
  else {
    const m = d.dot(e), den = dd * ee - m * m;
    s = den > 1e-9 ? clamp((m * f - c * ee) / den, 0, 1) : 0.5;
    t = (m * s + f) / ee;
    if (t < 0) { t = 0; s = clamp(-c / dd, 0, 1); } else if (t > 1) { t = 1; s = clamp((m - c) / dd, 0, 1); }
  }
  A.copy(p).addScaledVector(d, s); B.copy(a).addScaledVector(e, t);
  return s;
}

export class Empunha {
  constructor(raiz) {
    this.raiz = raiz;
    this.o = {};
    raiz.traverse((o) => { if (o.isBone) this.o[o.name] = o; });
    this.abre = 15; // graus que o braço armado abre na corrida
    this.torce = 0; // giro da palma e do punho que está valendo agora
    this.punho = new Q();
  }

  /** nome: arma na mão; grupo: objeto preso à pega; guarda: 0 no golpe, 1 fora dele; corre: 0 parado, 1 correndo; gesto: golpe em curso (gesto.js), que diz para onde a lâmina aponta. */
  atualiza(nome, grupo, guarda, corre, dt, gesto) {
    const lado = nome === 'arco' ? 'Left' : 'Right', outro = lado === 'Left' ? 'Right' : 'Left', fora = nome === 'arco' ? 1 : -1;
    const o = this.o, mao = o[lado + 'Hand'], ante = o[lado + 'ForeArm'], pega = grupo.parent, k = 1 - Math.exp(-dt * RITMO);
    if (lado !== this.lado) { this.lado = lado; this.torce = 0; this.punho.identity(); }
    this.raiz.updateWorldMatrix(true, true);
    inv.copy(this.raiz.matrixWorld).invert();
    // machado carregado: a mão segura mais perto da ponta do cabo, para ele não bater na coxa
    const sobra = nome === 'machado' || nome === 'picareta' ? 0.08 * guarda : 0, y0 = LAMINA[nome][0] + sobra, y1 = LAMINA[nome][1] + sobra;
    grupo.position.y = sobra;
    if (guarda > 0.001) this.gira(o[lado + 'Arm'], q1.setFromAxisAngle(t1.set(0, 0, 1), fora * lerp(7, this.abre, corre) * G * guarda).clone()); // cotovelo um pouco aberto
    // lança e tocha vão em pé: com o braço caído a mão não fecharia nelas, então o cotovelo dobra e leva o punho à frente
    const dobra = (nome === 'lanca' ? 52 * (1 - corre) : nome === 'tocha' ? 50 : 0) * guarda;
    if (dobra > 0.1) this.gira(ante, q1.setFromAxisAngle(t1.set(1, 0, 0), -dobra * G).clone());
    // guarda: ponta à frente e aberta para fora, subindo e descendo com o balanço do antebraço; parada no ar, a arma parece colada
    this.eixo(pega, dir);
    const braco = this.ponto(mao, new V()).sub(this.ponto(ante, new V())).normalize(), sobe = Math.asin(clamp(braco.y, -1, 1)) / G + 55;
    const alto = nome === 'arco' ? clamp(sobe * 0.3, -15, 15) : nome === 'lanca' ? lerp(64, 14, corre) : nome === 'tocha' ? 62 : /* de pé, longe da roupa */ lerp(-38 + clamp((sobe + 15) * 0.6, -13, 13), clamp(sobe * 0.4 - 8, -25, 24), corre), giro = (nome === 'arco' ? 4 : 20) * G * fora;
    quer.set(Math.sin(giro) * Math.cos(alto * G), Math.sin(alto * G), Math.cos(giro) * Math.cos(alto * G));
    if (nome === 'arco') this.vira = (this.vira ?? (dir.z < 0 ? -1 : 1)), quer.multiplyScalar(this.vira); // o arco não tem ponta: vale o lado que já estava à frente
    const alvo = dir.clone().applyQuaternion(UM.clone().slerp(q1.setFromUnitVectors(dir, quer), guarda));
    // palma: giro em volta do próprio antebraço
    const a = dir.clone().addScaledVector(braco, -dir.dot(braco)), b = alvo.clone().addScaledVector(braco, -alvo.dot(braco)), firme = clamp((Math.min(a.length(), b.length()) - 0.15) / 0.5, 0, 1);
    this.torce = lerp(this.torce, clamp(Math.atan2(a.clone().cross(b).dot(braco), a.dot(b)), -TORCE, TORCE) * firme * guarda, k);
    this.gira(ante, q1.setFromAxisAngle(braco, this.torce).clone());
    // punho
    this.eixo(pega, dir);
    q1.setFromUnitVectors(dir, alvo);
    const ang = 2 * Math.acos(clamp(Math.abs(q1.w), 0, 1));
    this.punho.slerp(UM.clone().slerp(q1, Math.min(0.92, PUNHO / Math.max(ang, 1e-6)) * guarda), k);
    this.gira(mao, this.punho);
    if (gesto && gesto.peso > 0 && nome !== 'arco') alvo.lerp(gesto.mira, gesto.peso).normalize();
    // afasta a lâmina do corpo
    this.ponto(pega, pondo);
    const partes = [...CORPO, ...(gesto && gesto.cabo > 0.3 ? [] : OUTRO).map(([p, q, r]) => [outro + p, q ? outro + q : 0, r])].map(([p, q, raio]) => {
      const A = this.ponto(o[p], new V());
      return [A, typeof q === 'string' ? this.ponto(o[q], new V()) : this.eixo(o[p], new V()).multiplyScalar(q).add(A), raio + FOLGA];
    });
    for (let volta = 0; volta < 8; volta++) {
      let mexeu = false;
      for (const [A, B, raio] of partes) {
        const p = ea.copy(pondo).addScaledVector(alvo, y0), d = eb.copy(alvo).multiplyScalar(y1 - y0), s = y0 + (y1 - y0) * perto(p, d, A, B, n1, n2), dist = n1.distanceTo(n2), falta = raio - dist;
        if (falta <= 0.0005) continue;
        n1.sub(n2);
        if (dist < 0.01) n1.set(fora, 0, 0);
        n1.addScaledVector(alvo, -n1.dot(alvo)).normalize();
        alvo.addScaledVector(n1, (Math.sign(s) * falta) / Math.max(0.12, Math.abs(s))).normalize();
        mexeu = true;
      }
      if (!mexeu) break;
    }
    // desviar da perna não pode virar tranco: fora do golpe a arma gira no máximo 900 graus por segundo
    if (this.final && this.nome === nome && guarda > 0.99) { const a = this.final.angleTo(alvo), max = 900 * G * dt; if (a > max) alvo.copy(this.final).applyQuaternion(UM.clone().slerp(q1.setFromUnitVectors(this.final, alvo), max / a)); }
    (this.final ||= new V()).copy(alvo); this.nome = nome;
    // a pega completa: a lâmina fica exatamente na direção pedida
    grupo.quaternion.identity();
    grupo.updateWorldMatrix(false, true);
    this.eixo(grupo, dir);
    q1.setFromUnitVectors(dir, alvo);
    this.cede = (2 * Math.acos(clamp(Math.abs(q1.w), 0, 1))) / G; // graus que a arma gira dentro da mão
    this.gira(grupo, q1.clone());
  }

  /** Onde a mão segura e para onde o cabo aponta, no espaço do corpo. */
  cabo(grupo) { grupo.updateWorldMatrix(true, false); return [this.ponto(grupo.parent, new V()), this.eixo(grupo, new V())]; }
  ponto(osso, v) { return v.setFromMatrixPosition(osso.matrixWorld).applyMatrix4(inv); }
  eixo(o, v) { return v.copy(Y).transformDirection(o.matrixWorld).transformDirection(inv); }

  // gira um objeto por q, dado no espaço do corpo
  gira(o, q) {
    this.raiz.getWorldQuaternion(q2);
    q3.copy(q2).multiply(q).multiply(q2.invert()); // no mundo
    o.parent.getWorldQuaternion(q2);
    o.quaternion.premultiply(q3.multiply(q2).premultiply(q2.clone().invert()));
    o.updateWorldMatrix(false, true);
  }
}
