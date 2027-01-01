import { RigBody } from './rigs.js';
import { tempo, ouveTrovao } from './tempo-bicho.js';
import { respingaAgua } from './toque-agua.js';
import { naCaverna, bocaOcupa, rochaEntre } from './rocha-bicho.js';
import { formaDoTronco } from './world3d.js';
import { RIO } from './nivel.js';
import { MEIO_TRONCO } from './flora.js';

// Animais do mundo ("Ecos do Cretáceo" e a onça): espécies, comportamento por máquina de estados
// simples e população em volta do jogador. O corpo é sempre um modelo com ossos (rigs.js); aranha e
// morcego, da caverna, têm movimento próprio (cavelife.js).
// Coordenadas do jogo: x leste, y sul, z cima. Escala: 1 m ≈ 48 unidades (jogador ≈ 85).

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// ---------- espécies ----------
// partes sem pelo da onça, em frações do comprimento: olhos e nariz (medidas por tools/estudio/foto.mjs)
// [x, y, z, raio, aspereza] em comprimentos: olhos molhados e nariz úmido
const LISO_ONCA = [[-0.049, 0.35, 0.441, 0.02, 0.05], [0.044, 0.348, 0.441, 0.02, 0.05], [0, 0.305, 0.5, 0.022, 0.3]];
const OLHO_AMAZON = [[-0.008, 0.569, 0.454, 1], [0.056, 0.57, 0.455, -1]]; // x, y, z, lado (1 = direito)
const NU_ONCA = [[-0.039, 0.354, 0.448, 0.026], [0.039, 0.354, 0.448, 0.026], [0, 0.302, 0.485, 0.03],
  [0, 0.315, 0.465, 0.11, 0.3]]; // no focinho o pelo é curto: comprido, ele engole o olho e o nariz
// Fora do jogo até ganharem modelo novo: a escultura destes dois não aguenta ser vista de perto. Para trazer de volta, tire o nome daqui.
export const GUARDADOS = new Set(['pycno', 'oxalaia']);
export const SPECIES = {
  // onça-pintada: só existe com o modelo rigado (bicho-onca.glb); ~2,4 m com a cauda
  onca: {
    nome: 'Onça-pintada', marcha: 'onca', biped: false, rig: 'onca', ring: 260, leap: true, crouch: true, temeFogo: true, brilho: true, turn: 3.5, hp: 90, carne: 4, length: 120, walk: 85, run: 420, aggressive: true, habitat: 'mata', bite: 15, aviso: 0.85, folego: 1.5,
    orelhas: [[0.357, 0.384, 0.087, 0.362, 0.426, 0.104], [0.376, 0.384, -0.076, 0.389, 0.431, -0.081]],
    bodyW: 16, bodyH: 20, galopa: true, onda: 25,
    deita: 0.4, virilha: [-0.15, 0.2, 0.19], olhos: { raio: 0.0125, fundo: 0.38, frente: 1.5, cor: '#8a7426', em: [[-0.049, 0.35, 0.441, 1], [0.03, 0.348, 0.451, -1, 0.64]] },
    tinta: [0.66, 0.74, 0.88], pelo: { compr: 0.85, fio: 0.2, cai: 1.1, nu: NU_ONCA }, pele: { tam: 3.5, forca: 0.25, rugas: 0.3, liso: LISO_ONCA },
  },
  pycno: {
    nome: 'Pycnonemosaurus', ele: true, biped: true, rig: 'pycno', length: 430, bodyW: 40, bodyH: 52,
    walk: 72, run: 300, aggressive: true, habitat: 'mata', bite: 22, ring: 480, hp: 200, carne: 8,
  },
  oxalaia: {
    nome: 'Oxalaia', ele: true, biped: true, rig: 'oxalaia', length: 560, bodyW: 42, bodyH: 54,
    walk: 64, run: 240, aggressive: true, habitat: 'rio', swim: true, bite: 28, ring: 520, hp: 240, carne: 10,
  },
  amazon: {
    nome: 'Amazonssauro', ele: true, desvia: true, biped: false, rig: 'amazon', length: 600, bodyW: 56, bodyH: 62,
    walk: 55, run: 130, marcha: 'amazon', aggressive: false, habitat: 'aberto', herd: 2, bite: 18, ring: 420, hp: 260, carne: 12, grazer: true, onda: 60, escamas: { tam: 1.5, forca: 0.7, estica: 1, vinco: 0.3, roseta: { passo: 4.2, quantos: 0.5, lama: 34 }, cabeca: [26, 2] }, unhas: { T: [-38, 0, 38] }, pele: { tam: 30, forca: 0.7, rugas: 0.5 },
    olhos: { raio: 0.0068, fundo: 0.62, cor: '#4a2f12', em: OLHO_AMAZON },
  },
  // cutia: caça pequena, de dia, no chão da mata. Não enfrenta ninguém: para, escuta e dispara em zigue-zague. ~55 cm
  cutia: {
    nome: 'Cutia', marcha: 'cutia', biped: false, rig: 'cutia', presa: true, aggressive: false, habitat: 'mata', length: 27, walk: 27, run: 330, turn: 8, hp: 10, carne: 2,
    bodyW: 4, bodyH: 9, corpo: 16, galopa: true, onda: 9, vista: 1900, deita: 0.46, pasta: 1.2, senta: { gira: 0.7, avanca: 0.185, desce: -0.07, abaixa: 0.13 }, tomba: -0.42, cai: [-0.42, 0.3], reflexo: 0.3, maos: [0.205, -0.085, 0.017],
    pelo: { compr: 0.85, fio: 0.1, cai: 1.5, gris: 0.75, camadas: 0.8, alcance: 0.5 }, pele: { tam: 0.7, forca: 0.15, rugas: 0.15 },
  },
  // paca: sai de noite, perto da água. Come de cabeça baixa (não segura comida com as mãos), gela ao ouvir gente e foge para o rio. ~70 cm
  paca: {
    nome: 'Paca', marcha: 'paca', biped: false, rig: 'paca', presa: true, noturna: true, swim: true, vau: 10, arranque: 600, gela: 0.8, aggressive: false, habitat: 'mata', length: 36, walk: 24, run: 265, turn: 6, hp: 18, carne: 3,
    bodyW: 7, bodyH: 13, corpo: 20, galopa: true, onda: 12, vista: 1900, deita: 0.3, pasta: 1.0, tomba: -0.3, cai: [-0.3, 0.25], reflexo: 0.3,
    pelo: { compr: 0.42, fio: 0.095, cai: 1.5, gris: 0.25, camadas: 0.6, alcance: 0.55 }, pele: { tam: 0.9, forca: 0.15, rugas: 0.15 },
  },
};

// ---------- um dinossauro ----------
let NEXT = 1;
const ARMA = 0.55; // s de aviso antes do bote (sp.aviso muda por espécie)
const TRAVA = 0.13; // s antes do salto em que a mira de quem avisa já não muda
export const ABERTA = 1.5; // quanto o golpe vale a mais em quem errou o bote e ainda não se refez
const suave = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const SUBIDA = 62; // unidades de altura por segundo ao escalar barranco

// onde bicho nenhum entra: o paredão da cachoeira, o que o jogador construiu e a boca da caverna
const barrado = (w, x, y, corpo = 20) => (!!w.naRocha && w.naRocha(x, y)) || (!!w.ocupado && w.ocupado(x, y, corpo * 0.7)) || bocaOcupa(w, x, y, corpo * 0.7);

// troncos (pela forma deles, com as sapopemas) e penhascos que chegam a r deste ponto: círculos [x, y, raio, ...]
// toras: também os troncos caídos da mata, para quem não passa por cima deles
export function solidos(w, x, y, z, r, toras = false) {
  const L = [];
  for (const p of w.streamer.propsNear(x, y, r + 400)) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (p.kind === 'cliff') { if (d < p.foot * 0.8 + r) L.push(p.x, p.y, p.foot * 0.8); continue; }
    if (toras && p.phys && MEIO_TRONCO[p.sp] && !(w.cut && w.cut.has(p.id))) { // tora: uma fila de círculos ao longo dela
      const L0 = MEIO_TRONCO[p.sp] * p.s, c = Math.cos(p.rot), s = -Math.sin(p.rot), q = 15 * p.s, u0 = (x - p.x) * c + (y - p.y) * s;
      if (d < L0 + q + r) for (let u = -L0; u <= L0; u += 18) if (Math.abs(u - u0) < r + q && Math.hypot(p.x + c * u - x, p.y + s * u - y) < q + r) L.push(p.x + c * u, p.y + s * u, q);
      continue;
    }
    if (!p.collider || (w.cut && w.cut.has(p.id)) || d > (p.sp === 'sumauma' ? 145 : 70) * (p.s || 1) + p.collider + r) continue;
    const T = formaDoTronco(p, z);
    for (let i = 0; i < T.length; i += 3) if (Math.hypot(T[i] - x, T[i + 1] - y) < T[i + 2] + r) L.push(T[i], T[i + 1], T[i + 2]);
  }
  return L;
}

export class Dino {
  /** kind: nome em SPECIES, ou a própria ficha (as lendas, que não entram na população) */
  constructor(kind, x, y, world) {
    this.id = NEXT++;
    this.kind = kind;
    this.sp = SPECIES[kind] || kind;
    this.x = x; this.y = y;
    this.z = world.groundZ(x, y);
    this.a = Math.random() * Math.PI * 2; // direção (rad, no plano)
    this.speed = 0;
    this.want = 0;
    this.t = Math.random() * 10;
    this.state = 'idle';
    this.timer = 1 + Math.random() * 3;
    this.home = [x, y];
    this.target = null;
    this.rest = 0; // 0 em pé → 1 deitado
    this.rear = 0; // empinar (saurópode comendo no alto / terópode rugindo)
    this.jaw = 0;
    this.swim = 0;
    this.biteCd = 0;
    this.scale = 0.9 + Math.random() * 0.2;
    this.hp = this.sp.hp || 150;
    this.dead = false;
    this.zig = 0; this.lance = 1; this.desvio = 0; // fuga em zigue-zague: a caça pode ser assustada antes de fugir pela primeira vez
    this.guarda = 40; // segundos que o corpo abatido fica no chão antes de sumir; quem ainda tira carne dele pode aumentar
  }

  // ---------- comportamento ----------
  okGround(world, x, y) {
    // bichos da caverna ficam no salão
    if (this.sp.cave) return !!world.cave && world.cave.walkable(x, y);
    const f = world.field, h = f.A(x, y);
    // água rasa (margem, igarapé) dá para atravessar; só a funda é do Oxalaia
    if (h < (this.sp.presa ? -6 : -30) && !this.sp.swim) return false; // a caça pequena não corre por cima do rio
    if (barrado(world, x, y, this.bodyR)) return false;
    if (world.emChamas && this.state !== 'flee' && world.emChamas(x, y)) return false; // incendio.js
    if (this.sp.temeFogo && world.fogoAfasta && this.state !== 'leap' && world.fogoAfasta(x, y, this)) return false; // noite.js
    if (h > 0 && f.slope(x, y) > (this.escala > 0 ? 3 : 1.5)) return false;
    return true;
  }

  pickTarget(world) {
    const sp = this.sp;
    for (let k = 0; k < 12; k++) {
      const a = Math.random() * Math.PI * 2, r = sp.cave ? 60 + Math.random() * 300 : 250 + Math.random() * 900;
      const x = this.home[0] + Math.cos(a) * r, y = this.home[1] + Math.sin(a) * r;
      if (!this.okGround(world, x, y)) continue;
      if (sp.cave) return [x, y];
      const h = world.field.A(x, y);
      // o Oxalaia fica no rio ou na margem; os outros em terra
      if (sp.habitat === 'rio' && h > 40) continue;
      if (sp.habitat !== 'rio' && h < 4) continue;
      return [x, y];
    }
    return null;
  }

  // manada: o companheiro escolhe um ponto perto do líder
  pertoDoLider(world) {
    const l = this.lider;
    if (l.dead || Math.hypot(l.x - this.x, l.y - this.y) > 1500) { this.lider = null; return null; }
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * Math.PI * 2, x = l.x + Math.cos(a) * 260, y = l.y + Math.sin(a) * 260;
      if (this.okGround(world, x, y) && world.field.A(x, y) > 4) return [x, y];
    }
    return null;
  }

  // susto: herbívoro dispara para longe, caçador larga a caça por um tempo
  assusta(rumo, tempoS = 3) {
    if (this.dead || this.sp.cave) return;
    if (this.sp.grazer || this.sp.presa) { this.rio = undefined; this.desvio = 0; this.zig = 1; this.rumo = rumo; this.setState('flee', tempoS); }
    else if (this.state === 'stalk' || this.state === 'roar') this.setState('retreat', 2.5);
    else if (this.state === 'rest') this.setState('idle', 1.5);
  }

  setState(s, t) {
    this.state = s;
    this.timer = t;
  }

  think(dt, world, player) {
    const sp = this.sp;
    if (this.dead) { this.want = 0; return; }
    const dx = player.x - this.x, dy = player.y - this.y;
    // um debaixo da terra e o outro em cima não se percebem: no mapa estão perto, mas há rocha no meio
    const sameSpace = !sp.cave === !naCaverna(world, player), dp = sameSpace ? Math.hypot(dx, dy) : Infinity;
    this.timer -= dt;
    this.biteCd -= dt;
    this.angry = Math.max(0, (this.angry || 0) - Math.max(0, dt));
    this.medo = Math.max(0, (this.medo || 0) - Math.max(0, dt));
    this.contorna = Math.max(0, (this.contorna || 0) - dt);
    if (sp.presa) { this.pensaPresa(dt, world, player); return; }
    const hostile = (sp.aggressive && !this.medo && (sp.cave || !(world.calma > 0))) || this.angry > 0.5;
    const hunting = ['roar', 'stalk', 'charge', 'arma', 'leap', 'cansa', 'retreat'].includes(this.state);
    // chuva forte abafa cheiro e som; de noite a onça enxerga melhor que você
    const sentido = (1 - 0.3 * tempo.chuva) * (sp.crouch && !sp.cave ? 1 + 0.35 * tempo.noite : 1);
    this.olha = sameSpace && !player.dead && dp < 520 && this.state !== 'rest' && this.state !== 'flee' ? angDiff(this.a, Math.atan2(dy, dx)) : null;
    if (this.olha !== null && Math.abs(this.olha) > 2) this.olha = null; // atrás do corpo não dá para olhar
    const alert = hostile && !hunting && !this.contorna && sameSpace && dp < sentido * (this.angry > 0 ? 900 : sp.habitat === 'rio' ? 650 : sp.cave ? 520 : sp.leap ? 700 : 560) && !player.dead;
    // desiste da caça: jogador longe, morto, ou o bicho longe demais de casa
    if (hunting && (dp > 1500 || !sameSpace || player.dead || Math.hypot(this.x - this.home[0], this.y - this.home[1]) > 2600)) {
      this.target = this.home; this.setState('walk', 20);
    }
    // quem ela caça está ao pé do fogo, na cerca ou na casa: em vez de atacar, ronda
    const N = sp.temeFogo ? world.noite : null;
    if (N && N.abrigoDe(this) && !player.dead && (alert || ['roar', 'stalk', 'charge', 'arma', 'retreat'].includes(this.state))) this.setState('ronda', 9);
    if (!this.saiDaPedra(dt, world)) switch (this.state) {
      case 'ronda': N.ronda(this, dt, world, player); break;
      case 'idle':
        this.want = 0;
        if (alert) { this.setState('roar', 1.6); break; }
        if (this.timer <= 0) {
          const r = Math.random();
          if (r < (sp.grazer ? 0.15 + 0.25 * tempo.noite : 0.15)) this.setState('rest', 8 + Math.random() * 10);
          else if (sp.grazer && r < 0.4) this.setState('eat', 4 + Math.random() * 3);
          else { this.target = (this.lider && this.pertoDoLider(world)) || this.pickTarget(world); this.setState(this.target ? 'walk' : 'idle', 12); }
        }
        break;
      case 'walk': {
        if (alert) { this.setState('roar', 1.6); break; }
        if (!this.target || this.timer <= 0) { this.setState('idle', 2 + Math.random() * 4); break; }
        const tx = this.target[0] - this.x, ty = this.target[1] - this.y;
        if (Math.hypot(tx, ty) < 80) { this.setState('idle', 2 + Math.random() * 5); break; }
        this.steer(dt, Math.atan2(ty, tx), sp.walk, world);
        // manso: se afasta do jogador que chega perto demais
        if (!hostile && dp < 220) this.setState('flee', 3);
        break;
      }
      case 'flee':
        // foge do susto (trovão, tiro) ou do jogador
        this.steer(dt, this.rumo ?? Math.atan2(-dy, -dx), sp.run, world);
        if (this.timer <= 0) { this.rumo = null; this.setState('idle', 2); }
        break;
      case 'rest':
        this.want = 0;
        if (this.timer <= 0 || (alert && this.rest < 0.5)) this.setState('idle', 1);
        if (!hostile && dp < 180) this.setState('flee', 3);
        break;
      case 'eat':
        this.want = 0;
        if (this.timer <= 0 || dp < 200) this.setState('idle', 1);
        break;
      case 'roar':
        // aviso justo: vira para o jogador (o terópode ruge; a onça só encara, agachada)
        this.want = 0;
        this.a += clamp(angDiff(this.a, Math.atan2(dy, dx)), -2.5 * dt, 2.5 * dt);
        if (this.timer <= 0) { this.orbit = Math.random() < 0.5 ? 1 : -1; this.setState('stalk', 3 + Math.random() * 4); }
        break;
      case 'stalk': {
        // rodeia o jogador a uma distância segura, devagar, procurando a hora do bote
        const R = (sp.ring || 400) * this.scale;
        const ang = Math.atan2(this.y - player.y, this.x - player.x) + this.orbit * 0.55;
        const tx = player.x + Math.cos(ang) * R - this.x, ty = player.y + Math.sin(ang) * R - this.y;
        this.steer(dt, Math.atan2(ty, tx), sp.walk * (sp.leap ? 1.4 : 1.2), world);
        // às vezes muda o sentido da volta
        if (Math.random() < dt * 0.15) this.orbit *= -1;
        if (this.timer <= 0 || this.trancada) this.setState('charge', 4); // presa na cerca com você: não há onde rodear
        break;
      }
      case 'charge': {
        // investida em linha reta; a onça pula no fim
        // perto do alvo freia e vira mais rápido (senão passa reto feito trem)
        const perto = dp < 320 * this.scale, rumo = Math.atan2(dy, dx), erro = Math.abs(angDiff(this.a, rumo));
        this.turnBoost = perto ? (sp.leap ? 1.5 : 2.2) : 1;
        // cerca no meio: vai pela abertura
        const via = N && N.via(this, player);
        if (via) { const l = Math.hypot(via[0] - this.x, via[1] - this.y); this.mira = Math.max(30, l); this.turnBoost = 1.5; this.steer(dt, Math.atan2(via[1] - this.y, via[0] - this.x), sp.run * 0.45, world); this.mira = 0; this.timer += dt * 0.8; break; }
        // quem salta e ainda está de lado, da ronda, quase para e se vira: só depois dispara
        this.steer(dt, rumo, (perto ? sp.run * 0.55 : sp.run) * (sp.leap && perto ? clamp(1.5 * Math.cos(erro) - 0.35, 0.2, 1) : 1), world);
        // quem avisa (onça) não morde na corrida: de perto também para, se encolhe e só então salta
        if (sp.leap && dp < 230 * this.scale && (dp > 90 || sp.aviso) && erro < 0.35 && ((sp.aviso && dp < 110) || this.caminhoLivre(world, rumo, dp))) this.setState('arma', sp.aviso || ARMA);
        else if (this.timer <= 0) this.setState('retreat', 1.5);
        break;
      }
      case 'arma': {
        // o aviso: para, se encolhe e rosna, ainda acompanhando com o corpo. A mira trava no salto, então quem
        // corre de lado enquanto ela está no ar escapa; quem fica parado ou só anda, não
        const rumo = Math.atan2(dy, dx);
        this.want = 0;
        // quem avisa para de se mexer um instante antes e salta para onde o jogador estava ali: já correndo de lado, mesmo na diagonal, dá para escapar
        if (sp.aviso && this.timer < TRAVA) this.ate ??= dp; else { this.ate = null; this.a += clamp(angDiff(this.a, rumo), -2.6 * dt, 2.6 * dt); }
        if (this.timer > 0) break;
        if (dp < 300 * this.scale && Math.abs(angDiff(this.a, rumo)) < 0.6 && ((sp.aviso && dp < 110) || this.caminhoLivre(world, this.a, dp))) this.salta((this.ate ?? dp) - 0.35 * (sp.length || 40) * this.scale); // cai com as patas no jogador, não o corpo por dentro dele
        else this.setState('retreat', 1.2);
        break;
      }
      case 'leap':
        // no ar: segue em frente sem virar; pousa e recua. Se errou e a espécie cansa, fica aberta um instante
        this.want = this.impulso;
        if (!(this.jz > 0)) { this.baque = 1; if (sp.folego && !this.acertou) this.setState('cansa', sp.folego); else this.setState('retreat', 1.4); }
        break;
      case 'cansa': // errou: freia derrapando, ofega de cabeça baixa e só depois se vira. É a hora de bater nela
        this.want = 0;
        if (this.timer < sp.folego * 0.55) this.a += clamp(angDiff(this.a, Math.atan2(dy, dx)), -1.3 * dt, 1.3 * dt);
        if (this.timer <= 0) this.setState('retreat', 1.4);
        break;
      case 'retreat':
        // depois do bote: se afasta para voltar a rodear
        this.steer(dt, Math.atan2(-dy, -dx) + (this.orbit || 1) * 0.6, sp.run * 0.55, world);
        if (this.timer <= 0) this.setState('stalk', 3 + Math.random() * 4);
        break;
    }
    // poses suaves
    const restT = this.state === 'rest' ? 1 : 0;
    this.rest += (restT - this.rest) * (1 - Math.exp(-dt * 1.2));
    const rearT = this.state === 'eat' ? 1 : this.state === 'roar' && this.timer > 0.3 ? 0.35 : 0;
    this.rear += (rearT - this.rear) * (1 - Math.exp(-dt * 2));
    const jawT = this.state === 'roar' && this.timer > 0.2 && this.timer < 1.4 ? 1 : (this.state === 'charge' || this.state === 'arma' || this.state === 'leap') && dp < 260 ? 0.8 : this.state === 'eat' ? 0.3 * (Math.sin(this.t * 6) > 0 ? 1 : 0) : 0;
    this.jaw += (jawT - this.jaw) * (1 - Math.exp(-dt * 10));
  }

  // Bicho de caça: come, fareja, escuta. Quanto mais depressa alguém vem, de mais longe ela ouve; parado, passa despercebido.
  pensaPresa(dt, world, player) {
    const sp = this.sp, surdo = (1 - 0.35 * tempo.chuva) * (sp.gela || 1), h = world.field.A(this.x, this.y); // quem gela deixa chegar mais perto antes de correr
    let foge = null, ouviu = null;
    for (const p of [player, ...(this.perigos || [])]) {
      if (p.dead || (p === player && naCaverna(world, p))) continue;
      const dist = Math.hypot(p.x - this.x, p.y - this.y), ouve = (110 + 310 * clamp((p.ritmo || 0) / 190, 0, 1)) * surdo;
      if (dist < ouve) { if (!foge || dist < foge.dist) foge = { p, dist }; } else if (dist < ouve * 1.7 && (p.ritmo || 0) > 12) ouviu = p;
    }
    if (this.state !== 'flee') this.seco = null;
    const calma = this.state !== 'flee' && this.state !== 'vigia';
    if (foge && this.state !== 'flee') { this.setState('flee', 2.2 + Math.random() * 1.5); this.rumo = null; this.seco = null; this.rio = undefined; this.zig = 0; this.lance = Math.random() < 0.5 ? 1 : -1; this.deQuem = foge.p; }
    else if (ouviu && calma) { this.deQuem = ouviu; this.empe = this.state === 'come' || Math.random() < 0.5; this.setState('vigia', 2.5 + Math.random() * 3); }
    this.olha = null;
    if (!this.saiDaPedra(dt, world)) switch (this.state) {
      case 'flee': {
        const p = this.deQuem || player, longe = Math.atan2(this.y - p.y, this.x - p.x);
        this.zig -= dt;
        if (this.zig <= 0) { this.zig = 0.45 + Math.random() * 0.5; this.lance *= -1; this.desvio = this.lance * (0.35 + Math.random() * 0.5); }
        if (sp.swim && h < -(sp.vau || 30)) { // no rio: mergulha, nada para longe e só volta à terra quando o perigo passou
          this.ar = (this.ar || 0) + dt; this.preso = 0;
          this.steer(dt, longe + this.desvio * 0.5, 105, world);
          if (this.timer <= 0) { if (Math.hypot(p.x - this.x, p.y - this.y) > 650) this.setState('idle', 0.1); else this.timer = 0.8; }
          break;
        }
        if (this.rio === null && (this.semRio = (this.semRio ?? 2.5) - dt) <= 0) { this.rio = undefined; this.semRio = 2.5; } // não achou ou não deu para chegar: tenta de novo de outro lugar
        if (sp.swim && this.rio === undefined) this.rio = this.achaAgua(world, longe);
        if (this.rio && this.preso < 0.4) {
          const a = Math.atan2(this.rio[1] - this.y, this.rio[0] - this.x);
          if (Math.cos(a - longe) < -0.35) this.rio = undefined; // o perigo ficou no caminho: procura outra saída
          else { this.escala = Math.max(this.escala, 0.3); this.preso = this.speed < 60 ? (this.preso || 0) + dt : 0; this.timer = Math.max(this.timer, 0.5); this.steer(dt, a + this.desvio * 0.35, sp.run, world); break; }
        }
        if (this.seco) { // presa numa língua de areia ou num degrau do barranco: vai reto até a terra firme mais perto
          const x = this.seco[0] - this.x, y = this.seco[1] - this.y, e = angDiff(this.a, Math.atan2(y, x)); this.preso = 0; this.timer = Math.max(this.timer, 0.5);
          if (Math.hypot(x, y) < 14 || (this.seco[2] -= dt) <= 0) this.seco = null; else { this.a += clamp(e, -9 * dt, 9 * dt); this.want = Math.abs(e) < 0.6 ? sp.run * 0.45 : 0; break; }
        }
        // encurralada no barranco ou na beira da água: escolhe a saída mais longe de quem persegue, e sem saída sobe o barranco
        this.preso = this.speed < 60 ? (this.preso || 0) + dt : 0;
        if (this.preso > 0.45) {
          this.preso = 0; if (this.rio) { this.semRio = 2.5; this.rio = null; } this.lado = -(this.lado || 1); this.desvio = 0; this.zig = 1.4;
          let melhor = null, nota = -1.2;
          for (const ate of [170, 60]) if (melhor === null) for (let k = 0; k < 16; k++) { // sem saída comprida (ponta de terra na água), serve uma curta
            const a = longe + (k * Math.PI) / 8, n = Math.cos(a - longe) + Math.random() * 0.5;
            if (n > nota && [3, 9, 25, 60, 110, 170].every((m) => m > ate || this.okGround(world, this.x + Math.cos(a) * m, this.y + Math.sin(a) * m))) { nota = n; melhor = a; }
          }
          if (melhor === null || (this.presoEm && Math.hypot(this.x - this.presoEm[0], this.y - this.presoEm[1]) < 40)) this.escala = 3;
          if (this.presoEm && Math.hypot(this.x - this.presoEm[0], this.y - this.presoEm[1]) < 40) this.seco = this.terraPerto(world, p); // segunda vez no mesmo lugar
          this.presoEm = [this.x, this.y];
          this.rumo = melhor ?? longe; this.timer = Math.max(this.timer, 1.4);
        }
        this.steer(dt, (this.rumo ?? longe) + this.desvio, sp.run, world);
        if (this.timer <= 0) { this.rumo = null; if (Math.hypot(p.x - this.x, p.y - this.y) > 800) { this.home = [this.x, this.y]; this.empe = true; this.setState('vigia', 3 + Math.random() * 3); } else this.timer = 0.8; }
        break;
      }
      case 'vigia': { // imóvel, cabeça alta, virada para o barulho
        const p = this.deQuem || player, w = angDiff(this.a, Math.atan2(p.y - this.y, p.x - this.x));
        this.want = 0; if (Math.abs(w) < 1.9) this.olha = w;
        if (this.timer <= 0) this.setState('idle', 0.5 + Math.random());
        break;
      }
      case 'walk': {
        const tx = this.target ? this.target[0] - this.x : 0, ty = this.target ? this.target[1] - this.y : 0;
        if (!this.target || this.timer <= 0 || Math.hypot(tx, ty) < 40) { this.setState('idle', 0.6 + Math.random() * 1.5); break; }
        this.steer(dt, Math.atan2(ty, tx), sp.walk * (this.pressa || 1), world);
        if (this.margem && h > -12) this.escala = Math.max(this.escala, 0.3); // sobe o barranco da margem
        if (this.margem && h > 6) { this.margem = false; this.home = [this.x, this.y]; } // saiu da água: passa a viver deste lado
        break;
      }
      case 'come': case 'fareja': case 'rest':
        this.want = 0;
        if (this.timer <= 0) this.setState('idle', 0.6 + Math.random());
        break;
      default: // parada um instante, escolhendo o que fazer
        this.want = 0;
        if (this.timer <= 0) {
          const r = Math.random(), dorme = sp.noturna ? 0.85 * (1 - tempo.noite) : 0.55 * tempo.noite;
          if (h < (sp.vau ? 4 : -2)) { this.target = this.achaTerra(world, player); this.pressa = 2; this.margem = !!this.target; this.setState(this.target ? 'walk' : 'idle', this.target ? 40 : 1); } // na água não come nem dorme: vai para a margem
          else if (r < dorme) this.setState('rest', 12 + Math.random() * 14);
          else if (r < dorme + 0.3) this.setState('come', 7 + Math.random() * 9);
          else if (r < dorme + 0.55) this.setState('fareja', 2 + Math.random() * 3);
          else {
            this.target = this.pickTarget(world);
            // passeio não atravessa o rio: nadar é para fugir
            if (this.target && [0.25, 0.5, 0.75, 1].some((m) => world.field.A(this.x + (this.target[0] - this.x) * m, this.y + (this.target[1] - this.y) * m) < -2)) { this.target = null; if ((this.ilhada = (this.ilhada || 0) + 1) > 5) { this.ilhada = 0; this.home = [this.x, this.y]; } } // a casa ficou do outro lado: muda de casa
            this.pressa = Math.random() < 0.25 ? 2.4 : 0.8 + Math.random() * 0.5; this.setState(this.target ? 'walk' : 'idle', 4 + Math.random() * 7); }
        }
    }
    const vai = (n, alvo, r) => { this[n] = (this[n] || 0) + (alvo - (this[n] || 0)) * (1 - Math.exp(-dt * r)); };
    const parada = this.speed < 6;
    vai('rest', this.state === 'rest' ? 1 : 0, this.state === 'flee' ? 9 : 1.5);
    vai('fundo', this.state === 'flee' && this.swim > 0.6 && (this.ar || 0) < 12 ? 1 : 0, 3); if (this.swim < 0.3) this.ar = 0;
    vai('senta', sp.senta && parada && (this.state === 'come' || (this.state === 'vigia' && this.empe)) ? 1 : 0, this.state === 'flee' ? 14 : 4);
    vai('maos', this.state === 'come' && this.senta > 0.85 && this.timer > 0.7 ? 1 : 0, this.state === 'flee' ? 18 : 6);
    vai('fareja', this.state === 'fareja' || (this.state === 'come' && this.senta < 0.5) ? 1 : 0, 5);
  }

  // a terra firme mais perto, de preferência longe de quem persegue: [x, y, segundos para chegar]
  terraPerto(world, p) {
    for (let r = 20; r <= 400; r += 20) {
      let m = null, nota = -1e9;
      for (let k = 0; k < 16; k++) { const x = this.x + Math.cos(k * 0.3927) * r, y = this.y + Math.sin(k * 0.3927) * r, n = Math.hypot(x - p.x, y - p.y); if (n > nota && world.field.A(x, y) > 5 && this.okGround(world, x, y)) { nota = n; m = [x, y, 5]; } }
      if (m) return m;
    }
    return null;
  }

  // a água funda mais perto que não fica do lado do perigo
  achaAgua(world, longe) {
    for (let r = 80; r <= 720; r += 60) {
      let melhor = null, nota = -0.2;
      for (let k = 0; k < 14; k++) { const a = longe + (k * Math.PI) / 7, n = Math.cos(a - longe), x = this.x + Math.cos(a) * r, y = this.y + Math.sin(a) * r; if (n > nota && world.field.A(x, y) < -34) { nota = n; melhor = [x + Math.cos(a) * 60, y + Math.sin(a) * 60]; } }
      if (melhor) return melhor;
    }
    return null;
  }

  // de dentro do rio: a margem baixa mais perto que não seja a de quem a espantou
  achaTerra(world, player, giro = 0) {
    const p = this.deQuem && !this.deQuem.dead ? this.deQuem : player, f = world.field;
    for (const longe of [600, 380, 0]) for (let r = 60; r <= 1100; r += 60) {
      let melhor = null, nota = 1e9;
      for (let k = 0; k < 16; k++) {
        const a = this.a + giro + (k * Math.PI) / 8, x = this.x + Math.cos(a) * r, y = this.y + Math.sin(a) * r, h = f.A(x, y), n = Math.abs(angDiff(this.a + giro, a));
        if (n < nota && h > 8 && h < 90 && Math.hypot(x - p.x, y - p.y) > longe && f.slope(x, y) < 0.9 && this.okGround(world, x, y)) { nota = n; melhor = [x + Math.cos(a) * 50, y + Math.sin(a) * 50]; }
      }
      if (melhor) return melhor;
    }
    return null;
  }

  // bote: o tempo no ar e a velocidade saem da distância, para cair no jogador e não onde calhar
  salta(dist) {
    const teto = this.sp.run * 1.15 * this.scale, ar = clamp(dist / (this.sp.run * 0.85), 0.42, 0.69);
    this.vz = 750 * ar; this.jz = this.jz || 0.01; // metade do tempo subindo, contra a gravidade de 1500
    this.impulso = Math.min(teto, dist / ar);
    this.speed = Math.max(this.speed, this.impulso * 0.6); // sai do lugar de uma vez: encolhida, não vinha com embalo e caía curto
    this.acertou = false;
    this.setState('leap', 2);
  }

  /** Bicho de pé no chão dá a volta na tora caída; no salto passa por cima, e o saurópode a transpõe no passo. */
  get contornaTora() { return !this.dead && !this.sp.cave && this.sp.bodyH < 50 && !(this.jz > 0) && this.state !== 'leap' && !this.lenda; }

  // chão permitido e nenhum tronco ou rochedo em linha reta até lá: no ar não dá para desviar
  caminhoLivre(world, ang, dist) {
    const fx = Math.cos(ang), fy = Math.sin(ang);
    for (let r = 20; r < dist + 20; r += 20) if (!this.okGround(world, this.x + fx * Math.min(r, dist), this.y + fy * Math.min(r, dist))) return false;
    if (this.sp.cave || !world.streamer) return true;
    const folga = (this.bodyR || 20) * 0.7;
    const T = solidos(world, this.x + fx * dist / 2, this.y + fy * dist / 2, this.z, dist / 2 + folga);
    for (let i = 0; i < T.length; i += 3) {
      const dx = T[i] - this.x, dy = T[i + 1] - this.y, s = dx * fx + dy * fy;
      if (s > 0 && s < dist && Math.abs(dx * fy - dy * fx) < T[i + 2] + folga) return false;
    }
    return true;
  }

  steer(dt, ang, speed, world) {
    // olha à frente: se for barranco ou água (para quem não nada), contorna. O caminho todo conta, não só a ponta,
    // e o lado do desvio fica escolhido por um tempo: trocando a cada quadro o bicho tremia parado na margem
    // a onça também desvia dos troncos antes de encostar: rondando devagar, ficava andando no lugar contra a árvore
    const folga = (this.bodyR || 20) * 0.75, T = [];
    if ((this.sp.temeFogo || this.sp.desvia) && world.streamer) { const L = solidos(world, this.x, this.y, this.z, 140 * this.scale + folga, this.contornaTora); for (let i = 0; i < L.length; i += 3) T.push([L[i] - this.x, L[i + 1] - this.y, L[i + 2] + folga]); }
    const semTronco = (a, look) => { const c = Math.cos(a), s = Math.sin(a); return !T.some(([x, y, r]) => { const k = x * c + y * s; return k > 0 && k < look + r && Math.abs(x * s - y * c) < r && Math.hypot(x - c * Math.min(k, look), y - s * Math.min(k, look)) < r; }); };
    let arvores = T.length > 0;
    const livre = (a, look) => (!arvores || semTronco(a, look)) && (this.sp.temeFogo ? [0.06, 0.3, 0.65, 1] : [0.3, 0.65, 1]).every((k) => this.okGround(world, this.x + Math.cos(a) * look * k, this.y + Math.sin(a) * look * k));
    const l = this.lado || 1;
    let best = null;
    const L0 = this.mira ? Math.min(this.mira, 140 * this.scale) : 140 * this.scale, L1 = 45 * this.scale;
    busca: for (const [look, desvia] of T.length ? [[L0, true], [L1, true], [L0, false], [L1, false]] : [[L0], [L1]]) for (const off of [0, 0.5, 1, 1.6, 2.2, 2.8, -0.5, -1, -1.6, -2.2, -2.8]) {
      arvores = desvia;
      if (!livre(ang + off * l, look)) continue;
      best = ang + off * l;
      if (off < 0) this.lado = -l;
      break busca;
    }
    // sem saída: gira no lugar para o lado escolhido até achar uma
    const semSaida = best === null, travado = this.travado > 0.2;
    if (semSaida) best = this.a + l;
    const turn = (this.sp.turn || (this.sp.biped ? 2.2 : 1.1)) * (this.state === 'charge' ? this.turnBoost || 1 : 1) * (travado ? 1.8 : 1) * dt;
    this.a += clamp(angDiff(this.a, best), -turn, turn);
    if (semSaida) { this.want = 0; return; }
    this.want = speed * this.scale;
  }

  // nasceu ou foi parar dentro do paredão da cachoeira: larga o que fazia e anda reto até o chão livre mais perto
  saiDaPedra(dt, world) {
    if (this.sp.cave || !barrado(world, this.x, this.y, this.bodyR)) { this.fora = null; this.pulaFora = 0; return false; }
    if (!this.fora) {
      let pula = this.pulaFora || 0;
      busca: for (let r = 20; r < 900; r += 20) for (let k = 0; k < 24; k++) {
        const c = Math.cos(k * Math.PI / 12), s = Math.sin(k * Math.PI / 12);
        if (![0, 30, 60].every((m) => this.okGround(world, this.x + c * (r + m), this.y + s * (r + m))) || pula-- > 0) continue;
        this.fora = [this.x + c * (r + 60), this.y + s * (r + 60)];
        break busca;
      }
      if (!this.fora) return false;
      this.pulaFora = (this.pulaFora || 0) + 5; // se travar neste caminho, o próximo é outro
    }
    if (this.state !== 'walk') this.setState('walk', 12);
    this.target = this.fora;
    const rumo = Math.atan2(this.fora[1] - this.y, this.fora[0] - this.x), erro = angDiff(this.a, rumo);
    this.a += clamp(erro, -2.5 * dt, 2.5 * dt);
    this.want = Math.abs(erro) < 0.8 ? this.sp.walk * this.scale : 0;
    return true;
  }

  // dano: devolve true se morreu
  damage(n) {
    if (this.dead) return false;
    this.hp -= n;
    if (this.hp <= 0) {
      this.dead = true;
      this.deadT = 0;
      this.state = 'dead';
      this.want = 0;
      return true;
    }
    this.fisgada = 1; // o corpo acusa o golpe
    // caçador muito ferido desiste e foge; os outros revidam
    if (this.sp.leap && !this.sp.cave && this.hp < (this.sp.hp || 150) * 0.3) { this.angry = 0; this.medo = 25; this.setState('flee', 6); }
    else if (this.state === 'cansa') this.angry = 25; // sem fôlego: apanha e não se refaz antes da hora
    else this.provoke();
    return false;
  }

  // no raso as patas vão no fundo do rio, e não na superfície: na cheia, a onça anda na várzea com água pelas pernas
  leito(h) { const sp = this.sp, v = sp.vau || (sp.cave || sp.swim ? 0 : sp.presa ? 8 : 30); return v && h < 0 ? Math.max(-v, h) * (1 - this.swim) : 0; }

  // levou um golpe: fica bravo por um tempo (herbívoros só atacam assim)
  provoke() {
    if (this.sp.presa) { this.rio = undefined; this.setState('flee', 4); return; }
    this.angry = 25;
    if (this.state !== 'chase') this.setState('roar', 1.2);
  }

  update(dt, world, player) {
    if (this.dead) this.deadT += dt; else this.t += dt; // morto, o relógio do corpo para: cabeça, cauda e respiração saem dele
    this.escala = Math.max(0, (this.escala || 0) - dt);
    this.think(dt, world, player);
    if (this.jz > 0 || this.vz > 0) {
      this.vz = (this.vz || 0) - 1500 * dt;
      this.jz = Math.max(0, (this.jz || 0) + this.vz * dt);
      if (this.jz === 0) this.vz = 0;
    }
    // corpo do aviso: 'prepara' junta a pose, 'treme' é o sapateado das patas de trás, que para um instante antes do salto
    const armando = this.state === 'arma' && this.sp.aviso ? 1 - this.timer / this.sp.aviso : -1, vai = (n, alvo, r) => { this[n] = (this[n] || 0) + (alvo - (this[n] || 0)) * (1 - Math.exp(-dt * r)); };
    if (this.sp.aviso) {
      vai('prepara', armando >= 0.08 ? 1 + 0.25 * suave(0.78, 0.95, armando) : 0, armando >= 0 ? 10 : 16);
      vai('treme', armando >= 0 ? suave(0.12, 0.3, armando) * (1 - suave(0.7, 0.82, armando)) : 0, 24);
      vai('arfa', this.state === 'cansa' ? 1 : 0, this.state === 'cansa' ? 7 : 4);
      this.passinho = (this.passinho || 0) + dt * 3.4; this.baque = (this.baque || 0) * Math.exp(-dt * 6);
    }
    this.fisgada = (this.fisgada || 0) * Math.exp(-dt * 9);
    const crouchT = this.state === 'cansa' ? 0.85 : this.sp.crouch && (this.state === 'stalk' || this.state === 'roar') ? 1 : this.state === 'ronda' ? (this.ronda?.junto ? 0.7 : 0) : this.state === 'arma' ? 1.5 : 0; // antes do bote, bem mais baixa
    this.crouch = (this.crouch || 0) + (crouchT - (this.crouch || 0)) * (1 - Math.exp(-dt * (this.state === 'arma' ? 9 : this.state === 'leap' ? 14 : 4)));
    const sp = this.sp;
    const acc = this.sp.presa && this.state === 'flee' ? this.sp.arranque || 1100 : this.state === 'leap' ? 2600 : this.state === 'arma' || this.state === 'cansa' ? 800 : this.want > this.speed ? 260 : 380; // no bote o impulso das patas traseiras vem de uma vez
    this.speed += clamp(this.want - this.speed, -acc * dt, acc * dt);
    const fx = Math.cos(this.a), fy = Math.sin(this.a);
    const eraAgua = this.naAgua, noAr = this.jz > 4;
    let passo = this.speed * dt;
    if (!noAr && !sp.cave && this.speed > 1) { // ladeira forte: o que limita é a altura ganha, não a corrida
      const teto = (this.escala > 0 ? SUBIDA : 200) * dt;
      const sobe = world.field.H(this.x + fx * passo, this.y + fy * passo) - world.field.H(this.x, this.y);
      if (sobe > teto) { passo *= teto / sobe; this.speed = passo / dt; } // as patas acompanham o passo lento
    }
    const nx = this.x + fx * passo, ny = this.y + fy * passo;
    // quem já está em lugar proibido (empurrado, barranco) pode sair dele
    const pedra = (x, y) => !sp.cave && barrado(world, x, y, this.bodyR);
    if (this.speed > 1 && (this.okGround(world, nx, ny) || (this.fora && pedra(this.x, this.y)) || (this.seco && !pedra(nx, ny)) || (!sp.cave && !pedra(nx, ny) && !this.okGround(world, this.x, this.y) && (world.field.H(nx, ny) > world.field.H(this.x, this.y) - 4 || (sp.presa && world.field.A(nx, ny) > (sp.swim ? -1e3 : -6)))))) { this.x = nx; this.y = ny; }
    else if (this.speed > 1) this.speed *= 0.5;
    // quer andar e não sai do lugar: larga o que fazia (a caça do outro lado do rio, o passeio sem caminho)
    const anda = this.state === 'walk' || this.state === 'stalk' || this.state === 'charge' || this.state === 'retreat' || (this.state === 'ronda' && !(this.ronda?.pausa > 0));
    const foi = this.onde ? Math.hypot(this.x - this.onde[0], this.y - this.onde[1]) : 1e9; this.onde = [this.x, this.y]; // de um quadro ao outro, já com os empurrões: contra um tronco as patas andavam e o corpo não
    this.travado = anda && (this.speed < Math.max(8, 300 * dt) || (foi < this.speed * dt * 0.25 && !sp.cave)) ? (this.travado || 0) + dt : Math.max(0, (this.travado || 0) - dt * 2);
    if (this.travado > 1.6) {
      this.travado = 0; this.lado = -(this.lado || 1); this.fora = null; this.contorna = 2.5; // sai do canto antes de encarar de novo: irritada, voltava a rosnar no mesmo lugar
      // sem saída por lado nenhum, ou duas vezes seguidas no mesmo lugar: está preso na faixa entre a água funda e o barranco. Sobe o barranco no braço
      const saida = [...Array(12)].some((_, k) => [30, 80, 140].every((m) => this.okGround(world, this.x + Math.cos(k * 0.524) * m, this.y + Math.sin(k * 0.524) * m)));
      if (!saida || (this.presoEm && Math.hypot(this.x - this.presoEm[0], this.y - this.presoEm[1]) < 40)) this.escala = 5;
      this.presoEm = [this.x, this.y];
      if (this.state !== 'walk' && !(this.angry > 0) && !this.ronda) this.medo = 4;
      // procura um lugar com o caminho livre na saída
      this.target = null;
      if (this.margem) this.target = this.achaTerra(world, player, this.lado * (1 + Math.random())); // outro ponto da margem
      for (let k = 0; k < 6 && !this.target; k++) { const p = this.pickTarget(world), a = p && Math.atan2(p[1] - this.y, p[0] - this.x); if (p && [30, 80, 140].every((m) => this.okGround(world, this.x + Math.cos(a) * m, this.y + Math.sin(a) * m))) this.target = p; }
      if (!this.target) this.escala = Math.max(this.escala, 5); // sem saída por lado nenhum: já começa a subir, em vez de ficar parada
      this.setState(this.target ? 'walk' : 'idle', this.target ? 8 : 0.6);
    }
    // nadando: corpo afunda até as costas ficarem na linha d'água
    const h = world.field.A(this.x, this.y);
    this.naAgua = !sp.cave && h < -2;
    // entrou correndo ou caiu do bote dentro d'água
    if (this.naAgua && ((!eraAgua && this.speed > 90) || (this.noAr && !noAr))) respingaAgua(this.x, this.y, clamp(this.speed / 350, 0.3, 1), sp.onda || 25);
    this.noAr = noAr;
    const swimT = sp.swim && h < -(sp.vau || 30) ? 1 : 0;
    this.swim += (swimT - this.swim) * (1 - Math.exp(-dt * (sp.vau ? 5 : 2)));
    if (this.dead && this.fundo) this.fundo *= Math.exp(-dt * 1.2); // abatida no mergulho: o corpo sobe e boia
    // chão: terreno (água rasa = superfície) ou, na caverna, o piso dela
    const g = sp.cave ? world.floorAt(this.x, this.y, this.z) : RIO.z + Math.max(0, h) + this.leito(h);
    if (isFinite(g)) this.z += (g - this.z) * (1 - Math.exp(-dt * 30)); // rápido: na encosta, correndo, o corpo ficava meio metro no ar
    // mordida
    if ((sp.aggressive || this.angry > 0) && ((this.state === 'charge' && !sp.aviso) || this.state === 'leap') && this.biteCd <= 0 && this.mouth && !sp.cave === !naCaverna(world, player)) {
      // terópode morde (boca perto); saurópode pisoteia/empurra com o peito (cabeça fica no alto)
      const hit = sp.biped
        ? Math.hypot(player.x - this.mouth[0], player.y - this.mouth[1]) < 90 * this.scale && Math.abs((player.z || 0) + 40 - this.mouth[2]) < 200
        : this.chest && Math.hypot(player.x - this.chest[0], player.y - this.chest[1]) < (this.bodyR || 60) + (this.state === 'leap' ? 45 : 70); // no ar só pega quem está mesmo embaixo
      // de pé no alto (casa, pedra, tronco) ou atrás de parede ou rocha, a boca não chega
      if (hit && ((player.z || 0) - this.z < 96 + (this.jz || 0)) && !(world.parede && world.parede(player, this)) && !rochaEntre(world, [player.x, player.y, (player.z || 0) + 55], [this.x, this.y, this.z + (this.jz || 0) + 30])) {
        this.biteCd = 1.6;
        this.bit = this.acertou = true;
        if (this.state === 'charge') this.setState('retreat', 1.6);
      }
    }
  }
}

const EMPURRA = 130; // quanto um bicho é afastado de outro ou de um tronco, por segundo, além do que ele mesmo anda

// ---------- gerente: mantém alguns dinos em volta do jogador ----------
export class Dinos {
  constructor(scene, world) {
    this.world = world;
    this.scene = scene;
    this.rigs = null;
    this.todos = [];
    this.enabled = true;
    // trovão perto: a manada dispara junta para o mesmo lado e os caçadores recuam
    ouveTrovao(({ forca = 0.5 }) => {
      if (forca < 0.35) return;
      const rumo = Math.random() * Math.PI * 2;
      for (const d of this.list) d.assusta(rumo + (Math.random() - 0.5) * 0.5, 2 + forca * 2);
    });
  }

  // desligados no painel, os bichos não existem para ninguém: nem golpe, nem flecha, nem aviso
  get list() { return this.enabled ? this.todos : []; }

  spotFor(kind, cx, cy, rMin, rMax) {
    const w = this.world, f = w.field;
    for (let k = 0; k < 400; k++) {
      if (kind === 'paca' && k > 24) return null; // poucas tentativas por vez: sem rio por perto não nasce, e a busca não pesa no quadro
      const a = Math.random() * Math.PI * 2, r = rMin + Math.random() * (rMax - rMin);
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      const h = f.A(x, y), s = f.slope(x, y), v = this.vista;
      if (s > 0.5) continue;
      if (v && k < 350 && Math.cos(Math.atan2(y - v.y, x - v.x) - v.olhar) > 0.88) continue; // 28 graus para cada lado
      if (kind === 'oxalaia') {
        // margem de rio: terra baixa com água funda a poucos passos
        const near = [[200, 0], [-200, 0], [0, 200], [0, -200]].some(([ox, oy]) => f.A(x + ox, y + oy) < -20);
        if (h > 2 && h < 30 && near) return [x, y];
        continue;
      }
      if (h < 10 || barrado(w, x, y, 80)) continue;
      if ((kind === 'pycno' || kind === 'onca' || SPECIES[kind].presa) && !f.forest(x, y) && k < 300) continue;
      // a paca vive perto do rio
      if (kind === 'paca' && ![0, 1, 2, 3, 4, 5, 6, 7].some((i) => f.A(x + Math.cos(i * 0.785) * 420, y + Math.sin(i * 0.785) * 420) < -34)) continue;
      if (kind === 'amazon' && f.forest(x, y) && k < 300) continue;
      return [x, y];
    }
    return null;
  }

  spawn(kind, x, y) {
    const d = new Dino(kind, x, y, this.world);
    if (kind === 'amazon') d.lider = this.todos.find((o) => o.kind === kind && !o.dead && Math.hypot(o.x - x, o.y - y) < 1500) || null;
    this.todos.push(d);
    return d;
  }

  // um de cada perto do começo, para ver logo
  // olhar: direção da câmera ao abrir o jogo; ninguém nasce tampando a vista da cachoeira
  showcase(px, py, olhar = null) {
    const out = [];
    this.vista = olhar === null ? null : { x: px, y: py, olhar };
    for (const [kind, r0, r1] of [['amazon', 650, 1000], ['pycno', 900, 1300], ['oxalaia', 600, 1800], ['onca', 500, 800], ['cutia', 420, 760]]) {
      if (GUARDADOS.has(kind)) continue;
      const s = this.spotFor(kind, px, py, r0, r1);
      if (!s) continue;
      out.push(this.spawn(kind, s[0], s[1]));
      if (kind === 'amazon') { // o companheiro fica do lado de lá: mais longe do eixo da vista, nunca mais perto
        const l = Math.sign(Math.sin(Math.atan2(s[1] - py, s[0] - px) - (olhar ?? 0))) || 1, a = Math.atan2(s[1] - py, s[0] - px) + l * 1.57;
        this.spawn('amazon', s[0] + Math.cos(a) * 184, s[1] + Math.sin(a) * 184).home = out[out.length - 1].home;
      }
    }
    this.vista = null;
    return out;
  }

  // Um corpo de cada espécie, que nunca é descartado: segura os shaders na placa. Sem ele, o primeiro bicho a
  // aparecer (e todo o que voltava depois de o último sumir) parava o jogo por 0,2 a 0,3 s compilando.
  // Nos primeiros quadros, ainda atrás da tela de abertura, os moldes são desenhados minúsculos junto do jogador.
  aquece(player) {
    if (!this.moldes) {
      this.moldes = { n: 0, corpos: [] };
      for (const [kind, sp] of Object.entries(SPECIES)) {
        const rig = this.rigs[sp.rig]; if (!rig) continue;
        const d = new Dino(kind, player.x, player.y, this.world), b = sp.makeBody ? sp.makeBody(this.scene, rig, d) : new RigBody(this.scene, rig, sp);
        this.moldes.corpos.push([d, b]);
      }
    }
    const M = this.moldes; if (M.n > 12) return;
    if (M.n < 12 || !this.segura) M.n++; // durante a abertura ficam em cena até o ensaio desenhá-los
    for (const [d, b] of M.corpos) {
      d.x = player.x; d.y = player.y; d.z = player.z || 0; d.scale = 0.004; d.t += 0.016;
      b.update(d, this.world, true, 0.016);
      if (M.n > 12) { b.group.visible = false; b.group.updateMatrixWorld(true); b.group.matrixWorldAutoUpdate = false; }
    }
  }

  update(dt, player, events) {
    if (this.rigs) this.aquece(player);
    for (const d of this.todos) if (d.body && !this.enabled) d.body.update(d, this.world, false, dt);
    if (!this.enabled) return;
    // longe demais: some; população repõe longe da vista
    this.todos = this.todos.filter((d) => {
      // longe demais some; abatido fica d.guarda segundos no chão
      const keep = Math.hypot(d.x - player.x, d.y - player.y) < (d.sp.noturna && !d.dead && tempo.noite < 0.1 ? 1950 : 6000) && !(d.dead && d.deadT > d.guarda); // de dia a paca volta para a toca quando ninguém está perto
      if (!keep && d.body) d.body.dispose();
      return keep;
    });
    const want = { amazon: 3, pycno: 1, oxalaia: 1, onca: this.rigs && this.rigs.onca ? 1 : 0, cutia: this.rigs && this.rigs.cutia ? 3 : 0, paca: this.rigs && this.rigs.paca && tempo.noite > 0.3 ? 2 : 0 }; // a paca só sai no escuro
    for (const k of GUARDADOS) want[k] = 0;
    for (const d of this.list) want[d.kind]--;
    for (const kind of Object.keys(want)) if (want[kind] > 0 && Math.random() < dt * 0.3) {
      const s = this.spotFor(kind, player.x, player.y, ...(SPECIES[kind].presa ? [1950, 3100] : [2600, 4200])); // a pequena some no mato bem antes
      if (s) this.spawn(kind, s[0], s[1]);
    }
    const embaixo = naCaverna(this.world, player);
    // o que a caça ouve: o jogador e a onça, cada um no seu ritmo
    if (dt > 0) { const v = this.jx === undefined ? 0 : Math.hypot(player.x - this.jx, player.y - this.jy) / dt; player.ritmo = (player.ritmo || 0) + (Math.min(v, 400) - (player.ritmo || 0)) * (1 - Math.exp(-dt * 5)); this.jx = player.x; this.jy = player.y; }
    const perigos = this.list.filter((o) => o.kind === 'onca' && !o.dead); for (const o of perigos) o.ritmo = o.speed;
    for (const d of this.list) {
      const dist = Math.hypot(d.x - player.x, d.y - player.y);
      if (d.sp.presa) d.perigos = perigos;
      d.update(dt, this.world, player);
      if (d.dead && !d.contou) { d.contou = true; for (const o of this.list) if (o !== d && o.kind === d.kind && d.sp.grazer) o.assusta(Math.atan2(o.y - player.y, o.x - player.x), 5); }
      if (d.bit) { d.bit = false; events.push({ type: 'mordida', dino: d }); }
      // corpo: modelo com ossos (rigs.js); aranha e morcego têm movimento próprio (cavelife.js)
      const rig = this.rigs && this.rigs[d.sp.rig];
      if (rig && !d.body) d.body = d.sp.makeBody ? d.sp.makeBody(this.scene, rig, d) : new RigBody(this.scene, rig, d.sp);
      if (d.body) d.body.update(d, this.world, dist < (d.sp.vista || 4200) && (embaixo || !d.sp.cave), dt);
      // o corpo empurra o jogador (quadril e peito)
      if (d.pelvis && dist < 600 && !d.sp.cave === !embaixo) for (const c of [d.pelvis, d.chest]) {
        const r = (d.bodyR || d.sp.bodyW * d.scale) + 26;
        const dx = player.x - c[0], dy = player.y - c[1], dd = Math.hypot(dx, dy);
        if (dd < r && dd > 0.01 && (player.z || 0) < c[2] + d.sp.bodyH * d.scale) { const e = Math.min(r - dd, 480 * dt); if (player.cambaleia?.movendo) { d.x -= (dx / dd) * e * 0.5; d.y -= (dy / dd) * e * 0.5; continue; } /* cambaleando, ele anda com os próprios passos: quem cede é o bicho */ player.x += (dx / dd) * e; player.y += (dy / dd) * e; } // aos poucos: a onça que cai em cima não joga ninguém 1 m para o lado num quadro só
      }
    }
    this.separate(dt);
  }

  // ninguém atravessa ninguém: animais entre si (círculos no quadril e no peito) e contra
  // troncos de árvore e penhascos (círculos do mundo)
  separate(dt = 1 / 60) {
    const L = this.list, w = this.world, era = L.map((d) => [d.x, d.y]);
    for (const d of L) d.antes = !d.sp.cave && !barrado(w, d.x, d.y, d.bodyR) ? [d.x, d.y] : null;
    const pts = (d) => {
      const r = (d.bodyR || 30) * 1.15;
      // longe ou escondido o corpo não se mexe e estes pontos ficam velhos: empurrariam sem parar
      return d.pelvis && d.chest && d.body && d.body.group.visible ? [[d.pelvis[0], d.pelvis[1], r], [d.chest[0], d.chest[1], r]] : [[d.x, d.y, r]];
    };
    for (let i = 0; i < L.length; i++)
      for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j];
        if (!a.sp.cave !== !b.sp.cave) continue; // um está debaixo da terra e o outro em cima
        if (Math.abs(a.x - b.x) > 900 || Math.abs(a.y - b.y) > 900 || Math.abs((a.z || 0) - (b.z || 0)) > 250) continue;
        for (const [ax, ay, ar] of pts(a)) for (const [bx, by, br] of pts(b)) {
          const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy), m = ar + br;
          if (d >= m || d < 0.01) continue;
          // o maior empurra mais: cada um anda a sua parte proporcional
          const push = (m - d) / d, wa = br / m, wb = ar / m;
          a.x -= dx * push * wa; a.y -= dy * push * wa;
          b.x += dx * push * wb; b.y += dy * push * wb;
        }
      }
    for (const d of L) {
      if (d.sp.cave) { // lá embaixo não há árvores; ninguém é empurrado para fora do salão
        const h = w.cave && w.cave.hall, r = h ? Math.hypot(d.x - h.x, d.y - h.y) : 0, m = h ? h.r * 0.69 : 0;
        if (r > m) { d.x = h.x + ((d.x - h.x) / r) * m; d.y = h.y + ((d.y - h.y) / r) * m; }
        continue;
      }
      const r0 = (d.bodyR || 30);
      const P = pts(d), T = solidos(w, d.x, d.y, d.z, r0 + (P.length > 1 ? Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]) : 0), d.contornaTora);
      let mx = 0, my = 0;
      // o tronco são muitos círculos juntos: só o mais fundo empurra de cada vez, senão a soma jogava o bicho longe
      if (T.length) for (const [cx, cy, r] of P) for (let volta = 0; volta < 3; volta++) {
        let f = 0.01, ux = 0, uy = 0;
        for (let i = 0; i < T.length; i += 3) {
          const dx = cx + mx - T[i], dy = cy + my - T[i + 1], dd = Math.hypot(dx, dy), e = T[i + 2] + r * 0.7 - dd;
          if (e > f && dd > 0.01) { f = e; ux = dx / dd; uy = dy / dd; }
        }
        if (!ux && !uy) break;
        mx += ux * f; my += uy * f;
      }
      d.x += mx; d.y += my;
    }
    // o empurrão vem aos poucos: quem esbarrava num tronco ou noutro bicho aparecia mais de meio metro adiante de um quadro para o outro
    L.forEach((d, i) => { const [x, y] = era[i], l = Math.hypot(d.x - x, d.y - y), m = (EMPURRA + 1.05 * (d.speed || 0)) * dt; if (l > m) { d.x = x + ((d.x - x) / l) * m; d.y = y + ((d.y - y) / l) * m; } });
    for (const d of L) if (d.antes && barrado(w, d.x, d.y, d.bodyR)) [d.x, d.y] = d.antes; // um empurrão não põe ninguém dentro do paredão
    // as patas vão junto com o chão do lugar novo
    L.forEach((d, i) => { const [x, y] = era[i]; if (!d.sp.cave && !(d.swim > 0.05) && !(d.jz > 0) && (d.x !== x || d.y !== y)) d.z += w.field.H(d.x, d.y) - w.field.H(x, y); });
  }

  // quem importa para o jogador: abatido não conta, e a caça pequena só aparece se não houver bicho perigoso no raio
  nearest(x, y, r, z = null, caca = true) {
    let best = null, bd = r;
    for (const d of this.list) {
      if (d.dead || (d.sp.presa && (!caca || (best && !best.sp.presa)))) continue;
      if (z !== null && Math.abs((d.z || 0) - z) > 300) continue; // outro andar (caverna)
      const dd = Math.hypot(d.x - x, d.y - y);
      if (dd < bd || (dd < r && best?.sp.presa && !d.sp.presa)) { bd = dd; best = d; }
    }
    return best;
  }
}
