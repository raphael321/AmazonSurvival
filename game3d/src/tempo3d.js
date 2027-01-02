import * as THREE from 'three';
import { CLIMA, publicaClima, avisaClima } from './clima.js';
import { SKY, SUN_DIR } from './sky.js';
import { LUZ } from './luz.js';
import { windSettings, windUniforms } from './wind.js';
import { AR } from './nevoa.js';
import { Ambiente } from './ambiente.js';
import { Raios } from './raios.js';
import { Trovao } from './trovao.js';

// O tempo que passa: hora do dia e mudança de clima. Decide os números (CLIMA) e os aplica no céu,
// no sol, na luz do céu, na névoa e no vento. A ordem imita a mata: o vento chega antes, o céu
// fecha, a luz cai, e só então chove. Na volta a chuva para primeiro e o chão seca por último.

export const TEMPOS = {
  sol: { nuvens: 0.46, espessura: 0.22, escuro: 0, chuva: 0, vento: 0.28, nevoa: 0, raios: 0 },
  nublado: { nuvens: 0.74, espessura: 0.4, escuro: 0.3, chuva: 0, vento: 0.4, nevoa: 0.2, raios: 0 },
  chuva: { nuvens: 0.92, espessura: 0.6, escuro: 0.6, chuva: 0.6, vento: 0.5, nevoa: 0.7, raios: 0.12 },
  tempestade: { nuvens: 0.96, espessura: 0.8, escuro: 1, chuva: 1, vento: 1, nevoa: 0.6, raios: 1 },
  abrindo: { nuvens: 0.5, espessura: 0.36, escuro: 0.05, chuva: 0, vento: 0.22, nevoa: 0.6, raios: 0 },
};
// para onde o tempo pode ir (peso) e quanto dura cada um, em segundos
const SEGUE = {
  sol: [['nublado', 1]], nublado: [['chuva', 0.5], ['tempestade', 0.25], ['sol', 0.25]],
  chuva: [['tempestade', 0.4], ['abrindo', 0.6]], tempestade: [['chuva', 0.35], ['abrindo', 0.65]], abrindo: [['sol', 0.8], ['nublado', 0.2]],
};
const DURA = { sol: [200, 380], nublado: [70, 140], chuva: [110, 220], tempestade: [90, 160], abrindo: [80, 130] };

export const tempoSettings = { automatico: true, relogio: true, diaMin: 30, noiteMin: 9 };

// luz por altura do sol (graus): cor e força do sol, céu, chão, horizonte (sRGB)
const CHAVES = [
  [-35, '#8fa8d8', 0.0, '#8e99a3', '#4b4f48', 1.25, '#1a212b'],
  [-14, '#8fa8d8', 0.0, '#8e99a5', '#4b4f4a', 1.95, '#222b37'],
  [-6, '#ff9a5c', 0.0, '#9298ae', '#4c4b49', 2.7, '#454c5c'], // crepúsculo: o céu ainda clareia mais que a lua, que acaba de nascer
  [-1, '#ff8442', 0.5, '#a89ab8', '#6b5646', 2.7, '#8f8893'],
  [4, '#ff9a55', 2.4, '#bdb6c8', '#7d6846', 2.7, '#b8a8a0'],
  [12, '#ffc489', 2.9, '#c9cdca', '#80744c', 2.55, '#c4bfae'],
  [28, '#ffe2b8', 4.6, '#cfd8d6', '#8a8452', 2.4, '#bdcac6'],
  [48, '#ffedd0', 5.0, '#d1dbd6', '#8f8a55', 2.55, '#c0ccc9'],
  [90, '#fff4e2', 5.2, '#d3ddd9', '#8f8a55', 2.6, '#c1cfd0'],
].map(([g, s, si, c, t, ci, h]) => ({ g, sol: new THREE.Color(s), si, ceu: new THREE.Color(c), chao: new THREE.Color(t), ci, hor: srgb(h) }));
function srgb(hex) { const n = parseInt(hex.slice(1), 16); return new THREE.Vector3(n >> 16, (n >> 8) & 255, n & 255).divideScalar(255); }

const sm = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp;
const FECHADO = { ceu: new THREE.Color('#aebbc0'), chao: new THREE.Color('#6f7159'), hor: srgb('#9ca3a0'), horT: srgb('#5e6462') };
const LUAR = new THREE.Color('#b6c0d2'), CLARAO = new THREE.Color('#cfdcff'), INCL = 0.176;

export class Tempo {
  /** refs = luzes de referência da caverna (hemi, sun, fog e os valores de base). */
  constructor(scene, renderer, sky, refs, camera) {
    Object.assign(this, { renderer, sky, refs });
    this.v = { ...TEMPOS.sol }; // valores de agora
    this.falta = 150;
    this.desl = new THREE.Vector3();
    this.solVis = 1;
    this.brilho = 1; // para scene.environmentIntensity: iguala a força do mapa do céu à da HemisphereLight
    camera.layers.enable(2); // chuva, folhas soltas e fumaça: só a câmera do jogo desenha
    refs.hemi.layers.enable(2); refs.sun.layers.enable(2);
    this.scene = scene; this.ambiente = new Ambiente(renderer, sky); this.versao = -1;
    this.raios = new Raios(scene);
    this.facho = new THREE.DirectionalLight(CLARAO, 0); // o relâmpago vem de um lado; sem sombra própria, dura dois ou três quadros
    scene.add(this.facho);
    this.trovao = new Trovao(camera);
    this.sol = new THREE.Vector3(); this.lua = new THREE.Vector3();
    this.base = { sol: new THREE.Color(), ceu: new THREE.Color(), chao: new THREE.Color(), hor: new THREE.Vector3() };
    const q = new URLSearchParams(location.search);
    CLIMA.hora = q.has('hora') ? Number(q.get('hora')) : 7.9; // começo da manhã: o sol entra de frente, baixo, pela trilha
    if (q.has('hora')) tempoSettings.relogio = false;
    if (TEMPOS[q.get('clima')]) { this.pula(q.get('clima')); tempoSettings.automatico = false; }
    this.aplica(0, { x: 0, y: 0 });
  }

  /** Começa a mudar para outro tempo (a passagem leva cerca de um minuto). */
  muda(estado) {
    if (!TEMPOS[estado] || estado === CLIMA.estado) return;
    avisaClima('muda', { de: CLIMA.estado, para: estado });
    CLIMA.estado = estado;
    const [a, b] = DURA[estado];
    this.falta = a + Math.random() * (b - a);
  }

  /** Vai direto para um tempo, sem passagem (abrir o jogo, painel, fotos). */
  pula(estado, hora = CLIMA.hora) {
    this.muda(estado);
    this.v = { ...TEMPOS[estado] };
    CLIMA.hora = hora;
    CLIMA.chuva = this.v.chuva;
    CLIMA.molhado = this.v.chuva > 0 ? 1 : estado === 'abrindo' ? 0.8 : 0;
    this.refaz = true;
  }

  passa(dt) {
    if (tempoSettings.relogio) {
      const dia = CLIMA.hora >= 6 && CLIMA.hora < 18;
      CLIMA.hora = (CLIMA.hora + (dt * 12) / ((dia ? tempoSettings.diaMin : tempoSettings.noiteMin) * 60)) % 24;
    }
    if (tempoSettings.automatico && (this.falta -= dt) <= 0) {
      let r = Math.random();
      for (const [para, peso] of SEGUE[CLIMA.estado]) if ((r -= peso) <= 0) { this.muda(para); break; }
    }
    const a = TEMPOS[CLIMA.estado], v = this.v;
    // aproxima com velocidade própria (unidades por segundo): cada coisa muda no seu tempo
    const anda = (k, alvo, sobe, desce) => { v[k] += Math.max(-desce * dt, Math.min(sobe * dt, alvo - v[k])); };
    anda('vento', a.vento, 0.045, 0.02);
    // o céu só abre depois que a chuva enfraquece
    if (a.nuvens > v.nuvens || CLIMA.chuva < 0.35) { anda('nuvens', a.nuvens, 0.014, 0.010); anda('espessura', a.espessura, 0.016, 0.014); }
    anda('escuro', a.escuro * sm(v.nuvens, 0.55, 0.95), 0.03, 0.016);
    anda('chuva', a.chuva * sm(v.nuvens, 0.78, 0.92), 0.035, 0.03);
    anda('nevoa', Math.max(a.nevoa, CLIMA.encanto || 0), CLIMA.encanto ? 0.05 : 0.016, 0.010); // encanto: a névoa do Curupira (lendas.js)
    anda('raios', a.raios * sm(v.nuvens, 0.8, 0.98), 0.03, 0.05);
    CLIMA.chuva = v.chuva;
    CLIMA.molhado = Math.min(1, Math.max(0, CLIMA.molhado + (v.chuva > 0.03 ? (0.012 + 0.05 * v.chuva) * dt : -dt * (0.0035 + 0.007 * (1 - v.nuvens) * (1 - CLIMA.noite)))));
  }

  aplica(dt, foco, caverna = 0) {
    const v = this.v, r = this.refs, b = this.base;
    // caminho do sol perto do equador: nasce a leste, passa quase a pino, se põe a oeste
    const an = ((CLIMA.hora - 6) / 12) * Math.PI;
    this.sol.set(Math.cos(an), Math.sin(an) * Math.cos(INCL), -Math.sin(an) * Math.sin(INCL)).normalize();
    this.lua.set(-this.sol.x * 0.86, -this.sol.y * 0.86, 0.5).normalize();
    const g = THREE.MathUtils.radToDeg(Math.asin(this.sol.y));
    let i = 0;
    while (i < CHAVES.length - 2 && g > CHAVES[i + 1].g) i++;
    const A = CHAVES[i], B = CHAVES[i + 1], k = THREE.MathUtils.clamp((g - A.g) / (B.g - A.g), 0, 1);
    b.sol.lerpColors(A.sol, B.sol, k); b.ceu.lerpColors(A.ceu, B.ceu, k); b.chao.lerpColors(A.chao, B.chao, k); b.hor.lerpVectors(A.hor, B.hor, k);
    let solForca = mix(A.si, B.si, k);
    const ceuForca = mix(A.ci, B.ci, k);
    CLIMA.noite = 1 - sm(g, -8, 3);
    CLIMA.nuvens = v.nuvens; CLIMA.nevoa = v.nevoa;
    // cobertura geral: do céu aberto ao teto fechado
    const fech = sm(v.nuvens, 0.5, 0.95);
    // nuvem de verdade passando na frente do sol
    this.solVis += (1 - this.sky.encoberto - this.solVis) * (dt ? 1 - Math.exp(-dt * 1.2) : 1);
    solForca *= mix(0.12 + 0.88 * this.solVis, 0.10, fech) * (1 - 0.7 * v.escuro * fech);

    // luz principal: sol enquanto ilumina; lua depois
    const lua = g < -3;
    SUN_DIR.copy(lua ? this.lua : this.sol);
    if (SUN_DIR.y < 0.09) { SUN_DIR.y = 0.09; SUN_DIR.normalize(); } // sombra não estica até o infinito
    LUZ.uSunDir.value.copy(SUN_DIR);
    const luar = sm(this.lua.y, 0, 0.22) * CLIMA.noite;
    if (lua) { r.sun.color.copy(LUAR); solForca = 1.2 * luar * sm(-g, 3, 7) * mix(1, 0.15, fech); } else { r.sun.color.copy(b.sol); solForca *= sm(g, -3, 0); } // troca de astro só com a luz em zero

    const clarao = CLIMA.relampago, a = this.ambiente.uniforms;
    r.hemi.color.copy(b.ceu).lerp(_c.copy(FECHADO.ceu).multiplyScalar(mix(1, 0.32, CLIMA.noite)), fech * 0.75);
    r.hemi.groundColor.copy(b.chao).lerp(_c.copy(FECHADO.chao).multiplyScalar(mix(1, 0.32, CLIMA.noite)), fech * 0.6);
    let ceu = ceuForca * mix(1, 0.95, fech) * (1 - 0.22 * v.escuro);
    a.uAlvo.value.copy(r.hemi.color); // o mapa do céu sai na mesma medida da HemisphereLight
    a.uChao.value.copy(r.hemi.groundColor);
    a.uMata.value.copy(r.hemi.color).add(_c.copy(r.sun.color).multiplyScalar(0.5 * solForca / ceu)).multiply(MATA);
    a.uSolDir.value.copy(SUN_DIR); a.uSolCor.value.copy(r.sun.color).multiplyScalar(solForca * 0.25 * Math.PI / ceu);
    if (clarao > 0.003) { r.hemi.color.lerp(CLARAO, clarao * 0.7); ceu += clarao * 2.0; }
    this.facho.position.copy(this.raios.dir).multiplyScalar(1000); this.facho.intensity = clarao > 0.003 ? clarao * 1.1 : 0;
    r.hemiBase = r.hemi.intensity = ceu;
    r.sunBase = r.sun.intensity = solForca;
    this.brilho = ceu / Math.PI;

    // horizonte e névoa: a mesma cor nos dois, senão a mata recorta contra o céu
    const h = SKY.horizonSrgb.copy(b.hor);
    _v.lerpVectors(FECHADO.hor, FECHADO.horT, v.escuro).multiplyScalar(mix(1, 0.2, CLIMA.noite)).multiplyScalar(mix(1, 0.72, sm(g, 14, 0) * (1 - CLIMA.noite)));
    h.lerp(_v, fech * 0.9);
    // ar úmido: azulado com o sol alto (a sombra das copas espalha o azul do céu), dourado só com ele baixo
    const ouro = 1 - sm(g, 6, 26);
    h.lerp(_v.set(mix(0.60, 0.80, ouro), mix(0.71, 0.77, ouro), mix(0.76, 0.60, ouro)), 0.62 * v.nevoa * (1 - fech) * sm(g, 2, 12) * (1 - 0.6 * sm(g, 45, 75)));
    h.lerp(_v.set(0.80, 0.85, 0.94), clarao * 0.2);
    SKY.horizon.setRGB(h.x, h.y, h.z, THREE.SRGBColorSpace);
    r.fogBase.copy(SKY.horizon);
    r.fog.color.copy(SKY.horizon);
    r.fogDensity = r.fog.density = 0.00022 * (1 + 0.22 * v.nevoa + 0.6 * v.chuva - 0.10 * CLIMA.noite);
    // ar úmido entre as árvores: mais denso junto do chão, aceso na direção do sol
    const cedo = 1 - sm(Math.abs(g), 4, 30);
    Object.assign(AR.uArSol.value, { x: SUN_DIR.x, y: SUN_DIR.y, z: SUN_DIR.z });
    _c.copy(r.sun.color).multiplyScalar(solForca * mix(0.05, 0.17, cedo) * (1 - caverna));
    Object.assign(AR.uArCor.value, { x: _c.r, y: _c.g, z: _c.b });
    Object.assign(AR.uArBruma.value, { x: 0.00008 * (1 + 1.2 * v.nevoa + 0.8 * v.chuva + 0.9 * cedo - 0.5 * CLIMA.noite) * (1 - caverna), y: 420, z: foco.z || 0 });

    // vento: o clima soma ao ajuste do painel
    windSettings.clima = mix(0.75, 2.6, v.vento);
    windSettings.rajada = v.vento;
    CLIMA.vento = v.vento;

    // céu
    const n = this.sky.nuvem.uniforms, u = this.sky.uniforms;
    n.uSol.value.copy(this.sol);
    n.uLuzDir.value.copy(lua ? this.lua : this.sol);
    if (n.uLuzDir.value.y < 0.02) { n.uLuzDir.value.y = 0.02; n.uLuzDir.value.normalize(); }
    n.uLuzCor.value.copy(lua ? LUAR : b.sol).multiplyScalar(lua ? 0.05 * luar : 1.5 * sm(g, -4, 14) + 0.04).lerp(_c.setScalar(1.5), 0.4 * sm(g, 15, 45));
    const escuro = 1 - sm(g, -15, 1); // o alto escurece depois do chão
    n.uAmbAlto.value.copy(b.ceu).multiplyScalar(0.30 * (ceuForca / 2.6) * mix(1, 0.10, escuro) * (1 - 0.45 * v.escuro));
    n.uAmbBaixo.value.copy(b.ceu).lerp(b.sol, 0.25 * (1 - fech)).multiplyScalar(0.20 * (ceuForca / 2.6) * mix(1, 0.09, escuro) * (1 - 0.42 * v.escuro));
    n.uCobertura.value = v.nuvens; n.uEspessura.value = v.espessura; n.uEscuro.value = v.escuro; n.uNoiteCeu.value = escuro;
    n.uTurvo.value = 1 + 0.6 * v.nevoa;
    const w = windUniforms.uWindDir.value, km = (6 + 22 * v.vento) * dt;
    this.desl.x -= w.x * km; this.desl.z -= w.y * km; this.desl.y -= dt * 0.8; // sobe fervendo devagar
    n.uDesl.value.copy(this.desl);
    u.uSol.value.copy(this.sol); u.uLua.value.copy(this.lua);
    u.uSolTom.value.copy(b.sol); u.uSolCara.value = sm(g, -3, 3) * (1 - fech * 0.95);
    u.uLuaCara.value = CLIMA.noite * sm(this.lua.y, 0, 0.15); u.uEstrelas.value = sm(CLIMA.noite, 0.6, 1);
    u.uClarao.value = clarao; u.uChuvaCeu.value = v.chuva; u.uRaioDir.value.copy(this.raios.dir);
    publicaClima();
  }

  update(dt, foco, camera, caverna = 0) {
    this.passa(dt);
    this.raios.update(dt, this.v.raios, foco, camera);
    CLIMA.relampago = this.raios.clarao * (1 - caverna);
    this.aplica(dt, foco, caverna);
    if (this.refaz) { this.refaz = false; this.sky.tudo(this.renderer); }
    else if (caverna < 0.5) this.sky.passo(this.renderer);
    if (this.versao !== this.sky.versao) { this.versao = this.sky.versao; this.scene.environment = this.ambiente.faz(); }
  }
}
const luma = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, MATA = new THREE.Color('#e2e4d2');
const _c = new THREE.Color(), _v = new THREE.Vector3();
