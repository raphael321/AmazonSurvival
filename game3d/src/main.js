import { filtroDaSombra, MAPA, LARGURA } from './sombra.js';
import * as THREE from 'three';
import { moldeDeRaiz } from './raizes.js';
import { ARREMESSO } from './golpes.js';
import { avanca, tenta, escala, beiraDeSubir, sonda } from './transpor.js';
import { encosta } from './rastro.js';
import { Sobrevive } from './sobrevive.js';
import { Pane } from 'tweakpane';
import { Input } from '../../game/src/engine/input.js';
import { Controles, MAOS } from './controles.js';
import { dentroDoMapa, paraOMundo, tempoDoQuadro } from './andar.js';
import { Player } from '../../game/src/entities/player.js';
import { Capybara } from '../../game/src/entities/capybara.js';
import { Canoas } from './canoa.js';
import { Montaria, TEXTO as MONTAR } from './montaria.js';
import { drawHud } from '../../game/src/systems/hud.js';
import { Popups, drawHeart } from '../../game/src/art/fx.js';
import { World3D } from './world3d.js';
import { DEFAULTS3D } from './field.js';
import { CapybaraMesh, PORTE } from './capivara3d.js';
import { PersonMesh } from './pessoa3d.js';
import { Cambaleio } from './reacao.js';
import { molha } from './real.js';
import { GUARDADOS, Dinos } from './dinos.js';
import { Waterfall } from './waterfall.js';
import { Inventory, Combat } from './combat.js';
import { Cave } from './cave.js';
import { Trilha, criaPocas, pocas } from './trilha.js';
import { mudaMirantes, ocupados, poeMirantes } from './mirante.js';
import { Escalada } from './escalada.js';
import { populateCave } from './cavelife.js';
import { loadRigs } from './rigs.js';
import { loadModels } from './assets.js';
import { GameMap } from './map3d.js';
import { updateWind, windSettings, windUniforms } from './wind.js';
import { Grass, grassSettings } from './grass.js';
import { Water } from './water.js';
import { WindTrails, Campfire } from './fx3d.js';
import { GameCamera } from './camera3d.js';
import { Fish } from './fish.js';
import { Tiro } from './arco.js';
import { Harpia } from './harpia.js';
import { galhosSecos } from './galho-seco.js';
import { Sky, SKY, SUN_DIR } from './sky.js';
import { abertura } from './abertura.js';
import { carregaTexturas } from './texturas.js';
import { loadFlora } from './assets.js';
import { registra } from './flora.js';
import { VISTA } from './vista.js';
import { LUZ, atualizaLuz } from './luz.js';
import { MODOS, Qualidade } from './qualidade.js';
import { Chuva } from './chuva.js';
import { Pos, imagem } from './pos.js';
import { Som } from './som.js';
import { criaPonto } from './pontos.js';
import { materialPoca } from './poca.js';
import { Tempo, TEMPOS, tempoSettings } from './tempo3d.js';
import { CLIMA } from './clima.js';
import { ARVORES } from './flora.js';
import { mochila, recebe, ITENS } from './itens.js';
import { baseDosIcones } from './icones.js';
import { Obras } from './obras.js';
import { Coleta } from './coleta.js';
import { Bolsa } from './bolsa.js';
import { Avisos } from './avisos.js';
import { Regias } from './regia.js';
import { Noite } from './noite.js';
import { Incendio } from './incendio.js';
import { Tocha } from './tocha.js';
import { Lendas } from './lendas.js';
import { Salvo, perguntaNaTela } from './salvo.js';
import { Destrava } from './destrava.js';
import { RIO, AnoDoRio, poeNivel } from './nivel.js';

// Piloto 3D do Amazon Survival (Three.js). Reaproveita do 2D: gerador Perlin, esqueleto
// com IK, lógica do jogador e da capivara, HUD. Coordenadas do jogo -> three: (x, z, y).

const STORE = 'amazon-survival-3d:params:v4'; // v4: relevo e rios amazônicos (os ajustes salvos antes voltam ao padrão)
const loadParams = () => {
  try { return { ...DEFAULTS3D, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; } catch (e) { return { ...DEFAULTS3D }; }
};
const saveParams = (p) => { try { localStorage.setItem(STORE, JSON.stringify(p)); } catch (e) { /* sem armazenamento */ } };

// ---------- renderer, cena, luz ----------
const host = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.AgXToneMapping; // curva de cinema: luz forte perde cor em vez de estourar
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false; // refeito quadro sim, quadro não (metade do custo)
renderer.shadowMap.type = THREE.PCFShadowMap;
filtroDaSombra(); // mais liso que o de fábrica
host.appendChild(renderer.domElement);
const hud = document.getElementById('hud');
const hctx = hud.getContext('2d');

const scene = new THREE.Scene();
scene.matrixAutoUpdate = false; // fica na origem: assim quem está parado não é recalculado a cada quadro
// perspectiva atmosférica: o longe se funde na cor do horizonte do céu
scene.background = SKY.horizon;
scene.fog = new THREE.FogExp2(SKY.horizon, 0.00023); // ar úmido da floresta

const hemi = new THREE.HemisphereLight('#c9dcec', '#8f8a55', 2.6);
scene.add(hemi);
// sol do topo-esquerda da tela (oeste no mundo), quente de fim de tarde
const sun = new THREE.DirectionalLight('#ffedd0', 4.0);
let caveLight = 0;
for (const l of [hemi, sun]) l.layers.enable(2); // a camada da chuva também recebe luz
const FUNDO_GRUTA = new THREE.Color('#0b0907');
sun.castShadow = true;
sun.shadow.mapSize.set(MAPA, MAPA);
Object.assign(sun.shadow.camera, { left: -LARGURA / 2, right: LARGURA / 2, top: LARGURA / 2, bottom: -LARGURA / 2, near: 50, far: 4000 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 1.5;
scene.add(sun, sun.target);
// luz de referência (a caverna escurece a partir destes valores)
const lightRefs = { hemi, sun, fog: scene.fog, hemiBase: 2.6, sunBase: 4.0, fogBase: SKY.horizon.clone(), fogDensity: 0.00023 };



const camera = new THREE.PerspectiveCamera(55, 1, 5, 14000);
const gameCam = new GameCamera(camera, renderer.domElement);
const sky = new Sky(scene);
const tempo = new Tempo(scene, renderer, sky, lightRefs, camera); // hora do dia, nuvens, chuva, vento e raios
const qualidade = new Qualidade(renderer);
try { const m = +localStorage.getItem(STORE + '-imagem'); if (m === 1 || m === 2) qualidade.escolhe(m); } catch { /* sem armazenamento */ }
const pos = new Pos(renderer, sun);

// ---------- mundo e entidades ----------
const params = loadParams();
const world = new World3D(scene, params);
const input = new Input(renderer.domElement);
const controles = new Controles(input, { mouse2: () => gameCam.locked }); // o botão direito só arremessa com o mouse preso; solto, ele gira a câmera
// cachoeira perto do começo: o jogador nasce de frente para ela
const waterfall = new Waterfall(scene, world);
const wfSite = waterfall.find(0, 0);
let spawn = null;
if (wfSite) {
  waterfall.build(wfSite);
  world.naRocha = (x, y) => waterfall.rocha(x, y);
  world.clearZones = waterfall.clearZones;
  world.fixed = waterfall.props;
  world.extras = [...world.fixed];
  spawn = waterfall.viewpoint();
}
if (!spawn) spawn = world.findSpawn(0, 0);
if (wfSite) {
  // clareira do ponto inicial até a queda: nada de árvore tampando a vista
  const tx = waterfall.top[0], ty = waterfall.top[1];
  for (let k = 0; k <= 6; k++) world.clearZones.push({ x: spawn[0] + (tx - spawn[0]) * (k / 6), y: spawn[1] + (ty - spawn[1]) * (k / 6), r: 170, corredor: true });
}
// caverna perto do início: a boca fica de frente para o jogador, numa clareira
const cave = new Cave(scene, world);
const caveSite = cave.find(spawn[0], spawn[1]);
if (caveSite) {
  cave.build(caveSite, null);
  world.cave = cave;
  world.clearZones.push({ x: caveSite.x, y: caveSite.y, r: cave.size * 0.8 });
  // o modelo da boca é vazado dos dois lados: um maciço de pedra tampa o fundo
  const bx = caveSite.x - caveSite.front[0] * cave.size * 0.5, by = caveSite.y - caveSite.front[1] * cave.size * 0.5;
  world.fixed.push({ id: 'caverna-fundo', kind: 'cliff', variant: 2, size: 1.5, foot: 140, x: bx, y: by, z: world.field.H(bx, by) - 10, shadow: 0 });
  // a pedra da caverna continua para os dois lados e para trás: afloramento, não um domo solto
  const [ffx, ffy] = caveSite.front;
  for (const [l, d, v, s] of [[-285, -150, 2, 1.0], [305, -120, 2, 1.25], [-150, -420, 2, 1.3], [210, -400, 2, 1.2], [470, -230, 2, 0.8]]) {
    const x = caveSite.x + ffx * d - ffy * l, y = caveSite.y + ffy * d + ffx * l, z = world.field.H(x, y);
    if (z > 6) world.fixed.push({ id: 'caverna-' + l, kind: 'cliff', variant: v, size: s, foot: 110 * s, x, y, z: z - 45, rot: Math.atan2(ffx, ffy) + l * 0.0012 });
  }
  world.extras = [...world.fixed];
  // chegada livre só na frente da boca (o resto do caminho é a trilha)
  world.clearZones.push({ x: spawn[0] + (caveSite.x - spawn[0]) * (5 / 6), y: spawn[1] + (caveSite.y - spawn[1]) * (5 / 6), r: 140 });
}
const fireSpot = world.findSpawn(spawn[0] - 220, spawn[1] + 120); // a trilha precisa saber onde fica o fogo antes de plantar
if (wfSite) {
  // o corredor reto só serviu para a caverna escolher lugar; agora a trilha abre a mata, e na
  // direção da queda sai apenas o que é alto o bastante para tampar a vista
  world.clearZones = world.clearZones.filter((z) => !z.corredor);
  const tx = waterfall.top[0], ty = waterfall.top[1];
  for (let k = 1; k <= 16; k++) world.clearZones.push({ x: spawn[0] + (tx - spawn[0]) * (k / 16), y: spawn[1] + (ty - spawn[1]) * (k / 16), r: 70 + k * 5, vista: true });
  world.setTrilha(new Trilha(world.field, { inicio: spawn, olhar: [tx, ty], queda: waterfall.base, caverna: caveSite, fogueira: fireSpot }));
}
const lugarDasPedras = world.field.trilha && { inicio: spawn, olhar: waterfall.top, trilha: world.field.trilha, evita: [...world.clearZones.filter((z) => !z.vista), { x: fireSpot[0], y: fireSpot[1], r: 150 }] };
if (lugarDasPedras) poeMirantes(world, lugarDasPedras); // pedras altas para subir com cipó ou corda
const pocasMesh = criaPocas(scene, world, materialPoca); // água das poças da trilha
// começa olhando para a cachoeira
if (waterfall.top) gameCam.yaw = Math.atan2(waterfall.top[1] - spawn[1], waterfall.top[0] - spawn[0]);
const player = new Player(...spawn);
const capy = new Capybara(...world.findSpawn(spawn[0] + 220, spawn[1] + 160));
player.z = world.groundZ(...spawn);
capy.z = world.groundZ(capy.x, capy.y);
// pés pisam no relevo de verdade (altura relativa à base do corpo)
player.rig.groundRel = (x, y) => world.groundAt(x, y, player.z) - player.z;
capy.rig.groundRel = (x, y) => world.groundAt(x, y, capy.z) - capy.z;
player.height = 88; // cápsula de colisão
capy.height = 62; capy.porte = PORTE;
capy.daPe = 30; capy.swimDepth = -30; // capivara nada com o lombo de fora
// flora e texturas fotográficas
const cargas = []; // a tela de abertura espera por elas
cargas.push(loadFlora(window.__ASSET_BASE || '').then((partes) => { registra(world.pool, partes); galhosSecos(world.pool); world.pool.dirty = true; }).catch((e) => console.error('flora não carregou', e)));
cargas.push(carregaTexturas(window.__ASSET_BASE || '').catch((e) => console.error('texturas não carregaram', e)));
cargas.push(loadModels(window.__ASSET_BASE || '').then((m) => { world.setModels(m); cave.setModels(m); }).catch((e) => console.warn('modelos não carregaram', e)));
const gameMap = new GameMap(world);
// clima: água com rio correndo, gramado em volta do personagem, traços de vento e fogueira
const water = new Water(scene, world);
if (cave.ready) water.uniforms.uGruta.value.set(cave.mouth.x, cave.mouth.y, 1500);
const grass = new Grass(scene, world);
const trails = new WindTrails(scene, world);
const fish = new Fish(scene, world, window.__ASSET_BASE || ''); fish.casco = (x, y, r) => canoas.tocaCasco(x, y, r);
world.clearZones.push({ x: fireSpot[0], y: fireSpot[1], r: 100, rasteira: true }); // acampamento limpo em volta do fogo
const harpia = new Harpia(scene, world, window.__ASSET_BASE || ''); // pousa nas árvores e voa em volta do jogador
cargas.push(harpia.carga.catch((e) => console.error('harpia não carregou', e)));
const campfire = new Campfire(scene, world, fireSpot[0], fireSpot[1]);
campfire.chama.scale.setScalar(0.62);
const playerMesh = new PersonMesh(scene, window.__ASSET_BASE || '');
campfire.ligaSombra(renderer, [playerMesh.group]);
if (params.corpo !== 'f') params.corpo = 'm';
playerMesh.chao = (x, y, z) => world.groundAt(x, y, z); // onde cada pé pisa
const vestePessoa = () => playerMesh.carrega(params.corpo).catch((e) => console.error('personagem não carregou', e));
cargas.push(vestePessoa());
const capyMesh = new CapybaraMesh(scene, window.__ASSET_BASE || '');
const popups = new Popups();
const chuva = new Chuva(scene, world);
const som = new Som(window.__ASSET_BASE || '');
// altura da água se o ponto está numa poça (respingos e som do passo)
world.nivelPoca = (x, y) => { for (const p of pocas) if (p.nivel > RIO.z && Math.abs(x - p.x) < p.r * 2 && Math.abs(y - p.y) < p.r * 2 && world.field.H(x, y) < p.nivel) return p.nivel + 1.3; };
// o jogo abre logo depois da chuva: sol baixo entrando pela mata, chão molhado, ar úmido. T muda o tempo, que também muda sozinho
params.chuva = false;
if (!new URLSearchParams(location.search).has('clima')) tempo.pula('abrindo');
const mudaTempo = () => { tempo.muda(params.chuva ? 'chuva' : 'sol'); saveParams(params); };
som.aoIniciar = (ac, saida) => { tempo.trovao.ctx = ac; tempo.trovao.saida = saida; };
// dinossauros (Ecos do Cretáceo): um de cada perto do começo, depois a população se mantém em volta
const dinos = new Dinos(scene, world);
dinos.showcase(spawn[0], spawn[1], gameCam.yaw);
// sucuris, aranhas e morcegos no salão da caverna
if (cave.ready) populateCave(dinos, cave);
// inventário (1–4: facão, machado, espada, arco) e combate
const inv = new Inventory();
const combat = new Combat(scene, world, dinos, inv);
combat.corpo = () => params.corpo;
if (cave.ready) { // minério: a picareta solta, E recolhe
  combat.minerios = cave.minerios;
  cave.minerios.aoCair = (p) => som.toca('pedra', 0.35 * Math.max(0.1, 1 - Math.hypot(p.pos.x - player.x, p.pos.z - player.y) / 700), 0.6);
}
player.escolheGolpe = (p, a) => vida.pesca.escolhe(a) || combat.escolhe(p, a);
// de que lado vem o som (-1 a 1) e quanto dele chega, de um ponto do chão
const ladoDe = (x, y) => { const { right } = gameCam.basis(), dx = x - player.x, dy = y - player.y, l = Math.hypot(dx, dy) || 1; return 0.75 * ((dx * right[0] + dy * right[1]) / l) * Math.min(1, l / 90); };
const seOuve = (x, y, alcance) => Math.max(0, 1 - Math.hypot(x - player.x, y - player.y) / alcance);
combat.aoBater = (tipo, longe, { arma, forte, tranco = 0.4 } = {}) => {
  const v = longe ? Math.max(0.1, 1 - longe.distanceTo(camera.position) / 1800) : 1;
  som.golpe(tipo, arma, (forte ? 0.95 : 0.8) * v, longe ? ladoDe(longe.x, longe.z) : 0);
  if (forte) som.abafa(0.7);
  if (!longe) gameCam.tranco(tranco);
};
combat.aoFerir = (d, { morreu, dano }) => { // o bicho grita e o corpo cede para longe de quem bateu
  const dx = d.x - player.x, dy = d.y - player.y, l = Math.hypot(dx, dy) || 1;
  d.recuo = [dx / l, dy / l, Math.min(1, dano / (0.35 * (d.sp.hp || 150)))];
  d.cala?.(); som.dor(d.kind, morreu, 0.75 * Math.max(0.12, seOuve(d.x, d.y, 1700)), ladoDe(d.x, d.y), 1.05 - 0.1 * ((d.scale || 1) - 0.9) / 0.2);
};
combat.aoRachar = (q) => som.toca('rangido', 0.75, 0.97 + Math.random() * 0.06, ladoDe(q.x, q.y));
combat.aoBaque = (q, [rx, ry]) => { // a copa bate no chão: folha, terra e o tranco que se sente nos pés
  const k = seOuve(q.x, q.y, 1500), up = new THREE.Vector3(0, 1, 0), ao = new THREE.Vector3(rx, 0, ry);
  som.toca('tombo', 0.95 * k, 0.95 + Math.random() * 0.1, ladoDe(q.x + rx * 200, q.y + ry * 200)); som.abafa(k); gameCam.tranco(0.9 * k);
  for (const m of [90, 170, 250, 330]) { const x = q.x + rx * m, y = q.y + ry * m, p = new THREE.Vector3(x, world.groundZ(x, y) + 6, y); if (world.field.A(x, y) < 0) continue; combat.impactos.solta('terra', p, up, ao, 4, 0.9); combat.impactos.solta('folha', p, up, ao, m > 100 ? 8 : 3, 1.2); }
};
// mochila, coleta e construção (itens.js, coleta.js, obras.js, bolsa.js)
baseDosIcones(window.__ASSET_BASE || '');
const toca = (n, v, t) => som.toca(n, v, t), aviso = (t, ruim) => bolsa.diz(t, ruim);
const obras = new Obras(scene, world, { aviso, som: toca, relva: grass, impactos: combat.impactos, fogo: campfire });
const regias = new Regias(world);
const coleta = new Coleta(world, { aviso, som: toca, impactos: combat.impactos, gesto: (o) => pega(o) });
/** A mão vai até a coisa; parado, o corpo também se vira para ela. */
function pega(o) {
  if (!player.attack && Math.hypot(player.vx, player.vy) < 30) player.angle = Math.atan2(o.y - player.y, o.x - player.x);
  playerMesh.faz('coletar', o);
}
coleta.quem = player; coleta.corpoDoToco = obras.corpos.toco;
combat.aoTombar = (q, rumo) => coleta.tombou(q, rumo, ARVORES[q.sp].madeira);
Object.defineProperty(player, 'fruits', { get: () => mochila.conta('camucamu'), set: (v) => { const d = v - mochila.conta('camucamu'); if (d > 0) recebe('camucamu', d); else if (d < 0) mochila.tira('camucamu', -d); } });
const prende = () => { try { renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); } catch { /* o navegador só deixa logo depois de um clique */ } };
const TELA = new Set(['mochila', 'fabrica', 'construir']);
const bolsa = new Bolsa({
  som: toca, perto: (t) => !!obras.perto(t, player.x, player.y, player.z || 0, 170), larga: (id, n) => coleta.larga(id, n), constroi: (id) => obras.escolhe(id),
  aoAbrir: () => { controles.calado = TELA; obras.escolhe(null); if (document.pointerLockElement) document.exitPointerLock(); },
  aoFechar: () => { controles.calado = null; prende(); },
});
addEventListener('wheel', (e) => { if (!obras.modo || bolsa.aberta) return; e.preventDefault(); e.stopPropagation(); obras.gira(Math.sign(e.deltaY)); }, { capture: true, passive: false });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && obras.modo) obras.escolhe(null); }); // Esc
// progresso salvo: cada parte guarda e devolve o seu estado (como acrescentar uma: salvo.js)
const salvo = new Salvo(params.seed, { vale: () => params.seed === salvo.semente, aviso, pergunta: perguntaNaTela });
salvo.parte('mochila', mochila);
salvo.parte('obras', obras);
salvo.parte('coleta', coleta);
if (cave.minerios) salvo.parte('minerios', cave.minerios);
// onde o jogador esteve firme pela última vez: no meio de um salto, de uma escalada ou do modo voo vale o lugar de antes
const firme = { x: player.x, y: player.y, z: player.z, gruta: false };
let chegada = null; // lugar salvo, seguro até tudo carregar: antes disso o chão e a caverna ainda não existem
const _r = (v) => Math.round(v * 10) / 10;
// 'vida' é a parte da sobrevivência (fome, sede); aqui o personagem no mundo
salvo.parte('jogador', {
  guarda: () => ({ x: _r(firme.x), y: _r(firme.y), z: _r(firme.z), gruta: firme.gruta, hp: Math.round(player.hp), olha: Math.round(gameCam.yaw * 100) / 100, arma: inv.sel, corpo: params.corpo }),
  volta: (d) => {
    if (d.hp > 0) player.hp = Math.min(player.maxHp, d.hp);
    if (Number.isFinite(d.olha)) gameCam.yaw = player.angle = d.olha;
    if (mochila.conta(d.arma) > 0) inv.sel = d.arma;
    if ((d.corpo === 'm' || d.corpo === 'f') && d.corpo !== params.corpo) { params.corpo = d.corpo; saveParams(params); vestePessoa(); }
    if ([d.x, d.y, d.z].every(Number.isFinite)) { chegada = { x: d.x, y: d.y, z: d.z, gruta: !!d.gruta }; Object.assign(firme, chegada); segura(); }
  },
});
// lança arremessada e não recolhida volta para a mão
salvo.parte('lancas', { guarda: () => combat.lancas.length, volta: (n) => { const sobra = n > 0 ? recebe('lanca', Math.min(n, 20)) : 0; if (sobra) coleta.larga('lanca', sobra, firme.x, firme.y); } });
salvo.parte('capivara', { passivo: true, guarda: () => ({ x: _r(capy.x), y: _r(capy.y), confianca: capy.trust, domada: capy.tamed, montada: montaria.montado && !capy.swimming }), volta: (d) => {
  capy.trust = d.confianca || 0; capy.tamed = !!d.domada;
  if (capy.tamed && Number.isFinite(d.x) && Number.isFinite(d.y)) { capy.x = d.x; capy.y = d.y; capy.z = world.groundZ(d.x, d.y); capy.home = [d.x, d.y]; montaVolta = !!d.montada; }
} });
const rio = new AnoDoRio({ hora: () => CLIMA.hora, avisa: (...x) => vida.avisa(...x), perto: () => !player.subsolo && world.field.H(player.x, player.y) < 60 });
salvo.parte('rio', { passivo: true, guarda: () => rio.guarda(), volta: (d) => rio.volta(d) }); // antes da hora do dia: o ano do rio conta a partir dela
salvo.parte('tempo', { passivo: true, guarda: () => ({ hora: Math.round(CLIMA.hora * 100) / 100, estado: CLIMA.estado }), volta: (d) => {
  if (Number.isFinite(d.hora) && TEMPOS[d.estado] && !/[?&](clima|hora)=/.test(location.search)) tempo.pula(d.estado, d.hora);
} });
let montaVolta = false; // salvou no lombo: volta no lombo
function segura() { Object.assign(player, { x: chegada.x, y: chegada.y, z: chegada.z, subsolo: chegada.gruta, vx: 0, vy: 0, vz: 0 }); }
const acampa = () => { escalada.solta(); player.escalada = null; [player.x, player.y] = world.findSpawn(fireSpot[0] + 80, fireSpot[1]); player.z = world.groundZ(player.x, player.y); player.vx = player.vy = player.vz = 0; player.salta = null; };
/** Tudo carregado: solta o jogador no lugar salvo. Se o mundo mudou ali numa versão nova, procura chão. */
function chega() {
  if (!chegada) return;
  segura();
  const H = world.field.H(chegada.x, chegada.y);
  if (chegada.gruta && !cave.inside(chegada.x, chegada.y, chegada.z)) acampa();
  else if (!chegada.gruta && chegada.z < H - 10) player.z = world.groundZ(player.x, player.y); // o terreno subiu
  chegada = null;
  if (montaVolta && capy.tamed && !player.subsolo && world.field.A(player.x, player.y) > -30) montaria.jaMontado();
  montaVolta = false;
  canoas.chega();
}
/** Jogo salvo de antes das pedras altas: a pedra que cairia em cima de casa, baú, coisa no chão, canoa, capivara ou jogador nasce em outro lugar. Depois, o lugar fica no salvo. */
function acertaPedras() {
  if (!lugarDasPedras || !salvo.achou) return;
  const jaHavia = !!salvo.dados.escalada; let presos = salvo.dados.escalada?.pedras; const novo = !presos;
  let evita = lugarDasPedras.evita; const eram = world.mirantes, igual = (m) => presos[m.nome] && Math.hypot(presos[m.nome][0] - m.x, presos[m.nome][1] - m.y) < 1;
  if (!presos) {
    const coisas = [...world.obras.map((q) => ({ x: q.x, y: q.y, z: q.z, r: q.item ? 100 : (q.phys?.reach || 60) + 60 })), ...canoas.lista.map((c) => ({ x: c.x, y: c.y, z: c.z, r: 170 }))];
    if (chegada && !chegada.gruta) coisas.push({ ...chegada, r: 60 }); if (capy.tamed) coisas.push({ x: capy.x, y: capy.y, z: capy.z, r: 60 });
    const maus = ocupados(world, coisas, jaHavia); if (!maus.length) return;
    evita = [...evita, ...coisas]; presos = Object.fromEntries(eram.filter((m) => !maus.includes(m)).map((m) => [m.nome, [m.x, m.y]]));
  } else if (eram.every(igual) && Object.values(presos).filter(Boolean).length === eram.length) return;
  mudaMirantes(world, { ...lugarDasPedras, evita, presos });
  escalada.pedrasNovas(novo && jaHavia ? eram.filter((m) => !world.mirantes.some((q) => q.nome === m.nome && Math.hypot(q.x - m.x, q.y - m.y) < 1)) : []);
}
// jogo novo: segundos em que nenhum bicho de cima da terra parte para o ataque, para dar tempo de olhar em volta e fazer a primeira ferramenta
const CALMA = 240;
cargas.push(Promise.all([obras.carrega(window.__ASSET_BASE || '').catch((e) => console.error('construções não carregaram', e)), salvo.abre()]).then(async () => {
  salvo.volta(); acertaPedras();
  world.calma = salvo.achou ? 0 : CALMA; // só no começo de jogo novo
  bolsa.mudo = false;
  // o lugar salvo pode ser longe do começo: espera a mata dali nascer atrás da tela de abertura
  if (chegada) for (let i = 0, vazia = 0; i < 100 && vazia < 3; i++) { await new Promise((r) => setTimeout(r, 100)); vazia = i > 4 && !world.streamer.stats.queue ? vazia + 1 : 0; }
}));
// animais com esqueleto (onça, amazonssauro): trocam o corpo assim que o arquivo chega
cargas.push(loadRigs(window.__ASSET_BASE || '', GUARDADOS).then((r) => { dinos.rigs = r; }));
// fome, sede, cansaço e febre; caça, pesca e cozinha
// casa não se ergue com um bicho dentro
obras.bichos = () => { const L = []; for (const d of dinos.list) if (!d.dead && !d.sp.cave && Math.hypot(d.x - player.x, d.y - player.y) < 900) for (const q of d.pelvis && d.chest ? [d.pelvis, d.chest] : [[d.x, d.y]]) L.push({ x: q[0], y: q[1], z: d.z, r: d.bodyR || 20 }); if (!montaria.ativo) L.push({ x: capy.x, y: capy.y, z: capy.z || 0, r: 16 }); return L; };
const vida = new Sobrevive({ scene, world, player, playerMesh, inv, combat, fish, campfire, som, tempo, dinos, obras, mira: () => { const [x, y] = gameCam.mode === 'terceira' ? gameCam.aim(player.x, player.y) : aimAtMouse(); return Math.atan2(y - player.y, x - player.x); }, desmaia: (de) => desmaia('Você desmaiou ' + de), fecha: () => bolsa.fecha(), livre: () => !obras.modo && !bolsa.aberta && !semMaos(),
  avisa: (texto, color, life) => { const [x, y] = toScreen(player.x, player.y, player.z + 100); popups.add(x, y - vida.pilha++ * 20, texto, { color, life }); } });
vida.pilha = 0;
const montaria = new Montaria({ world, player, capy, mesh: capyMesh, vida, avisa: (...x) => vida.avisa(...x), som: (n, v, t) => som.toca(n, v, t), tranco: (f) => gameCam.tranco(f) });
// corda com gancho e cipó: subir nas pedras altas (escalada.js)
const escalada = new Escalada({ scene, world, player, vida, coleta, pronto: () => salvo.pronto && !chegada, vistas: { ...(caveSite ? { gruta: { x: caveSite.x ?? fireSpot[0], y: caveSite.y ?? fireSpot[1], nome: 'Caverna', tipo: 'gruta' } } : {}), ...(waterfall.top ? { queda: { x: waterfall.top[0], y: waterfall.top[1], nome: 'Cachoeira', tipo: 'queda' } } : {}) }, avisa: (...x) => vida.avisa(...x), som: (n, v, t) => som.toca(n, v, t), tranco: (f) => gameCam.tranco(f), mao: (l = 'd') => playerMesh.maos.pega[l].getWorldPosition(new THREE.Vector3()) });
salvo.parte('escalada', { guarda: () => escalada.guarda(), volta: (d) => escalada.volta(d) });
escalada.cipos();
// noite perigosa: ronda das onças, lenha das fogueiras e onde é seguro (noite.js)
const noite = new Noite({ scene, world, player, dinos, obras, campfire, som, camera, avisa: (...x) => vida.avisa(...x) });
vida.noite = noite;
// fogo no mato: o que pega, o que apaga, quem foge (incendio.js)
const incendio = new Incendio({ scene, world, player, dinos, capy, harpia, campfire, som, camera, luz: cave.torch, avisa: (...x) => vida.avisa(...x),
  base: () => (obras.lar ? { x: obras.lar.x, y: obras.lar.y } : obras.moveis[0] || obras.casas?.[0] || null),
  feriu: (n, F) => {
    const s = toScreen(player.x, player.y, player.z + 95), dx = player.x - F.mx, dy = player.y - F.my, l = Math.hypot(dx, dy) || 1;
    popups.add(s[0], s[1], `-${n} queimadura`, { color: '#e2703d' }); som.toca('carne', 0.35, 1.3); gameCam.tranco(0.35); player.dor = { x: dx / l, y: dy / l, forca: 0.5 };
    if (player.hp <= 0) desmaia('Você desmaiou na fumaça');
  } });
const tocha = new Tocha({ player, inv, playerMesh, incendio, fogos: () => obras.fogos, som, avisa: (...x) => vida.avisa(...x) });
vida.tocha = tocha;
salvo.parte('tocha', { passivo: true, guarda: () => tocha.guarda(), volta: (d) => tocha.volta(d) });
salvo.parte('incendio', { passivo: true, guarda: () => incendio.guarda(), volta: (d) => incendio.volta(d) });
// mordida ou pancada: em pé no chão firme o corpo cambaleia e dá os passos que o seguram (reacao.js); no resto, só é empurrado
const cambaleio = (player.cambaleia = new Cambaleio());
function empurrado(kx, ky, longe, dor) {
  const cai = player.hp > 0 && !view.fly && !semMaos() && !player.salta && !player.swimming && player.grounded !== false && !vida.ocupado;
  if (cai) cambaleio.comeca(player, kx, ky, longe);
  else { player.vx += kx * 620 * longe; player.vy += ky * 620 * longe; }
  player.dor = { x: kx, y: ky, forca: dor, cai, firme: cambaleio.firme, soltaEm: cambaleio.soltaEm };
}
// as lendas da mata: Curupira, Boitatá e Mapinguari, encontros raros (lendas.js)
const lendas = new Lendas({ scene, world, player, dinos, combat, incendio, noite, som, mapa: gameMap, camera, coleta, obras, campfire, avisa: (...x) => vida.avisa(...x), tranco: (f) => gameCam.tranco(f), base: () => obras.lar || obras.moveis[0] || obras.casas?.[0] || null,
  feriu: (n, nome, kx, ky, forca) => {
    player.hp = Math.max(0, player.hp - n); player.attack = null;
    montaria.apanha(kx, ky); canoas.apanha(kx, ky); escalada.solta(60); empurrado(kx, ky, forca, forca); som.toca('carne', 0.7, 0.75); gameCam.tranco(0.9);
    const s = toScreen(player.x, player.y, player.z + 95); popups.add(s[0], s[1], `-${n} ${nome}!`, { color: '#e2553d' }); if (player.hp <= 0) { lendas.larga(); desmaia('Você desmaiou'); }
  } });
cargas.push(lendas.carrega(window.__ASSET_BASE || '').catch((e) => console.error('lendas não carregaram', e)));
salvo.parte('lendas', { passivo: true, guarda: () => lendas.guarda(), volta: (d) => lendas.volta(d) });
salvo.parte('noite', { passivo: true, guarda: () => noite.guarda(), volta: (d) => noite.volta(d) });
salvo.parte('vida', { passivo: true, guarda: () => vida.guarda(), volta: (d) => vida.volta(d) });
const view = { distance: 1150, pitch: 38, fly: false, shadows: true };

// ---------- painel (Tweakpane) ----------
const pane = new Pane({ title: 'Mundo (`)', expanded: true });
pane.element.parentElement.style.zIndex = 30;
const stats = { fps: 60, chunks: 0, fila: 0, msChunk: 0, draws: 0 };
const mon = pane.addFolder({ title: 'Monitor' });
mon.addBinding(stats, 'fps', { readonly: true, view: 'graph', min: 0, max: 90 });
mon.addBinding(stats, 'chunks', { readonly: true, format: (v) => v.toFixed(0) });
mon.addBinding(stats, 'fila', { readonly: true, format: (v) => v.toFixed(0) });
mon.addBinding(stats, 'msChunk', { readonly: true, label: 'ms/chunk', format: (v) => v.toFixed(1) });
mon.addBinding(stats, 'draws', { readonly: true, label: 'draw calls', format: (v) => v.toFixed(0) });
const groups = [
  ['Terreno', [
['Rios', [['meandros', 'meandros (curvas)', 0.3, 1.15, 0.05], ['rioLargura', 'largura do rio', 120, 520, 10], ['igarapes', 'igarapés', 0, 1, 0.05], ['lagos', 'lagos em ferradura', 0, 1, 0.05], ['varzea', 'largura da várzea', 200, 1800, 20], ['waterLevel', 'cheia / vazante', 0, 2, 0.05], ['blackWater', 'rios azuis (fração)', 0, 1, 0.05], ['bridges', 'pontes (chance)', 0, 1, 0.05], ['bridgeSpan', 'vão máx. da ponte', 150, 900, 10]]],
    ['Terra firme', [['terraFirme', 'altura do barranco', 40, 320, 5], ['heightScale', 'altura das colinas', 0, 3, 0.05], ['serras', 'serras', 0, 1.6, 0.05], ['heightExponent', 'expoente', 0.4, 4, 0.05], ['terrace', 'degraus', 0, 1, 0.05], ['maxSlope', 'subida máx.', 0.3, 3, 0.05]]],
    ['Ruído', [['frequency', 'frequência', 0.005, 0.15, 0.001], ['octaves', 'oitavas', 1, 8, 1], ['persistence', 'persistência', 0.1, 0.9, 0.01], ['lacunarity', 'lacunaridade', 1.2, 3.5, 0.05]]],
  ]],
  ['Bioma', [
    ['Mata', [['forestTrees', 'árvores', 0, 1.5, 0.05], ['bush', 'sub-bosque', 0, 1.5, 0.05], ['forestAmount', 'mata x clareiras', 0.3, 1, 0.01], ['forestScale', 'tamanho das clareiras', 4, 80, 1]]],
    ['Objetos', [['deco', 'troncos caídos', 0, 0.1, 0.002], ['camu', 'camu-camu', 0, 0.8, 0.01], ['rock', 'pedras', 0, 0.15, 0.005], ['cliffs', 'penhascos', 0, 1, 0.05]]],
  ]],
];
let rebuildTimer;
const rebuild = () => {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(() => {
    saveParams(params);
    world.setParams(params);
    // se o novo relevo enterrou alguém, procura chão firme por perto
    if (!world.isFree(player.x, player.y, 14)) [player.x, player.y] = world.findSpawn(player.x, player.y);
    if (!world.isFree(capy.x, capy.y, 22)) [capy.x, capy.y] = world.findSpawn(player.x + 150, player.y + 150);
    capy.home = [capy.x, capy.y];
    world.extras = [...world.fixed];
    grass.reset();
    water.reset();
  }, 150);
};
for (const [title, subs] of groups) {
  const f = pane.addFolder({ title, expanded: title === 'Terreno' });
  for (const [st, items] of subs) {
    const s = f.addFolder({ title: st });
    for (const [key, label, min, max, step] of items) s.addBinding(params, key, { label, min, max, step }).on('change', rebuild);
  }
}
const windF = pane.addFolder({ title: 'Vento e grama', expanded: false });
windF.addBinding(windSettings, 'strength', { label: 'força do vento', min: 0, max: 2.5, step: 0.05 });
windF.addBinding(windSettings, 'direction', { label: 'direção (°)', min: 0, max: 360, step: 1 });
windF.addBinding(windSettings, 'gust', { label: 'rajadas', min: 0, max: 1, step: 0.05 });
windF.addBinding(grassSettings, 'radius', { label: 'raio da grama', min: 250, max: 1200, step: 10 });
windF.addBinding(grassSettings, 'density', { label: 'densidade', min: 0, max: 1.5, step: 0.05 }).on('change', () => grass.reset());
windF.addBinding(grassSettings, 'height', { label: 'altura', min: 0.3, max: 2, step: 0.05 });
const tempoF = pane.addFolder({ title: 'Tempo e hora', expanded: false });
tempoF.addBinding(CLIMA, 'hora', { label: 'hora do dia', min: 0, max: 24, step: 0.05 }).on('change', (e) => { if (e.last) tempo.refaz = true; });
tempoF.addBinding(tempoSettings, 'relogio', { label: 'o dia passa' });
tempoF.addBinding(tempoSettings, 'automatico', { label: 'o tempo muda sozinho' });
for (const k of Object.keys(TEMPOS)) tempoF.addButton({ title: `Ir para: ${k}` }).on('click', () => tempo.muda(k));
const lendaF = pane.addFolder({ title: 'Lendas', expanded: false });
for (const [k, n] of [['curupira', 'Chamar o Curupira'], ['boitata', 'Chamar o Boitatá'], ['mapinguari', 'Chamar o Mapinguari']]) lendaF.addButton({ title: n }).on('click', () => { if (!lendas.chama(k)) aviso('Aqui não há lugar para ele: ande um pouco pela mata', true); });
lendaF.addButton({ title: 'Mandar embora' }).on('click', () => lendas.larga());
const camF = pane.addFolder({ title: 'Câmera e mundo', expanded: false });
camF.addBinding(gameCam, 'dist', { label: 'distância (3ª pessoa)', min: 160, max: 1200, step: 10 });
camF.addBinding(gameCam, 'sens', { label: 'sensibilidade do mouse', min: 0.0008, max: 0.006, step: 0.0001 });
for (const [k, label, max] of [['desfoque', 'desfoque de movimento', 1], ['feixes', 'feixes de sol', 2], ['brilho', 'brilho da lente', 2], ['contraste', 'contraste', 2.2], ['saturacao', 'cor', 1.5]]) camF.addBinding(imagem, k, { label, min: 0, max, step: 0.05 });
// volumes e tremor ficam salvos com os outros ajustes
for (const [k, dono, label] of [['volume', som, 'volume do som'], ['efeitos', som, 'golpes, passos e bichos'], ['ambiente', som, 'mata, água e chuva'], ['tremor', gameCam, 'tremor nas pancadas']]) { if (typeof params[k] === 'number') dono[k] = params[k]; camF.addBinding(dono, k, { label, min: 0, max: 1, step: 0.05 }).on('change', (e) => { params[k] = e.value; saveParams(params); }); }
camF.addBinding(dinos, 'enabled', { label: 'dinossauros' });
camF.addBinding(params, 'corpo', { label: 'personagem', options: { homem: 'm', mulher: 'f' } }).on('change', () => { saveParams(params); vestePessoa(); });
// cor da água fica salva junto com os outros ajustes (sem botão: grava sozinho ao mudar)
if (params.aguaReal === undefined) params.aguaReal = 1;
water.uniforms.uFiel.value = params.aguaReal;
camF.addBinding(params, 'aguaReal', { label: 'rios barrentos (0 = só azul)', min: 0, max: 1, step: 0.05 }).on('change', (e) => { water.uniforms.uFiel.value = e.value; saveParams(params); });
camF.addBinding(qualidade, 'auto', { label: 'segurar 60 FPS' });
camF.addBinding(view, 'fly', { label: 'modo voo' });
camF.addBinding(view, 'shadows', { label: 'sombras' }).on('change', () => { sun.castShadow = view.shadows; });
camF.addBinding(params, 'seed', { label: 'seed', min: 1, max: 99999, step: 1 }).on('change', rebuild);
camF.addButton({ title: 'Nova seed' }).on('click', () => { params.seed = 1 + Math.floor(Math.random() * 99998); pane.refresh(); rebuild(); });
camF.addButton({ title: 'Padrão' }).on('click', () => { Object.assign(params, DEFAULTS3D); pane.refresh(); rebuild(); });
camF.addButton({ title: 'Voltar ao acampamento' }).on('click', acampa); // saída para quem salvou preso em algum lugar
camF.addButton({ title: 'Copiar JSON' }).on('click', () => navigator.clipboard?.writeText(JSON.stringify(params, null, 2)).catch(() => {}));
pane.hidden = true;
addEventListener('keydown', (e) => {
  if (e.code === 'Backquote' || e.code === 'F1') { e.preventDefault(); pane.hidden = !pane.hidden; }
  // câmera travada em 3ª pessoa (a visão tática ficou só para depuração: F2)
  if (e.code === 'F2') gameCam.toggle();
  if (e.code === 'KeyT' && !e.repeat) { params.chuva = !(CLIMA.estado === 'chuva' || CLIMA.estado === 'tempestade'); mudaTempo();
    popups.add(sw / 2, sh * 0.3, params.chuva ? 'O tempo está fechando' : 'A chuva vai passar', { color: '#d8e4e6', life: 2 }); }
});

// ---------- tamanho ----------
let sw = 0, sh = 0;
function resize() {
  sw = host.clientWidth || innerWidth;
  sh = host.clientHeight || innerHeight;
  if (!sw || !sh) return;
  qualidade.aplica(); // a resolução depende do tamanho da janela
  renderer.setSize(sw, sh, false);
  const dpr = Math.min(devicePixelRatio || 1, 2);
  hud.width = Math.round(sw * dpr);
  hud.height = Math.round(sh * dpr);
  camera.aspect = sw / sh;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(host);
addEventListener('resize', resize);
resize();

// ---------- jogo ----------
const target = new THREE.Vector3(), _sx = new THREE.Vector3(), _sy = new THREE.Vector3();
let quadro = 0;
const toScreen = (x, y, z) => {
  const v = new THREE.Vector3(x, z, y).project(camera);
  return [(v.x * 0.5 + 0.5) * sw, (-v.y * 0.5 + 0.5) * sh, v.z < 1];
};
const raycaster = new THREE.Raycaster();
const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function aimAtMouse() {
  aimPlane.constant = -(player.z + 20);
  raycaster.setFromCamera(new THREE.Vector2((input.mouse.x / sw) * 2 - 1, -(input.mouse.y / sh) * 2 + 1), camera);
  const hit = new THREE.Vector3();
  return raycaster.ray.intersectPlane(aimPlane, hit) ? [hit.x, hit.z] : [player.x + 1, player.y];
}

function onStrike(p) {
  const fx = Math.cos(p.angle), fy = Math.sin(p.angle);
  // golpe com a arma da mão: animal à frente ou árvore (o machado derruba rápido)
  if (p.attack && p.attack.fisga) { vida.pesca.bate(p.attack); return; }
  if (p.attack && p.attack.golpe === ARREMESSO) { combat.arremessa(p, camera, playerMesh.armas.lanca); return; }
  if (!combat.strike(p) && inv.id === 'tocha') { tocha.encosta(p); return; }
  const dx = capy.x - p.x, dy = capy.y - p.y, d = Math.hypot(dx, dy);
  if (d < 75 && (dx * fx + dy * fy) / (d || 1) > 0.2) {
    capy.hitBy(p); som.toca('latido', 0.55, 0.95 + Math.random() * 0.1);
    const [x, y] = toScreen(capy.x, capy.y, capy.z + 55);
    popups.add(x, y, capy.tamed ? 'Ei!' : 'Ela perdeu a confiança', { color: '#f29a4b' });
  }
}

function inCaveHint() {
  return cave.inside(player.x, player.y, player.z);
}

/** Pedaço de minério solto ao alcance da mão. */
const minerioPerto = () => (player.subsolo && cave.ready ? cave.minerios.solto(player.x, player.y, player.z) : null);
// há bicho ou fruta ao alcance do E? Eles vêm antes de subir
const canoas = new Canoas({ scene, world, player, obras, vida, avisa: (...x) => vida.avisa(...x), som: (n, v, t) => som.toca(n, v, t), tranco: (f) => gameCam.tranco(f) });
salvo.parte('canoas', { guarda: () => canoas.guarda(), volta: (d) => canoas.volta(d) });
const levado = () => montaria.ativo || canoas.ativo, semMaos = () => levado() || canoas.empurra || escalada.ativo; // o corpo é do bicho ou da canoa; mãos ocupadas
// porta, baú, bancada e rede vêm antes; ao pé do fogo, assar e ferver vêm antes do menu da fogueira
const movel = () => { const u = obras.usa(player, gameCam.yaw, abreMovel); return u && u.texto.includes('fogueira') && vida.acao() ? null : u; };
/** O E é da capivara ainda arisca? Com fruta na mão, sim, a menos que se olhe para outra coisa; sem fruta ela só avisa do que gosta, e quem está colhendo ao lado dela colhe. */
const outraCoisa = () => { if (minerioPerto() || canoas.oferta(gameCam.yaw) || movel() || (!player.subsolo && world.nearestFruitBush(player.x, player.y, 80))) return true; const a = aoAlcance(); return !!a && !a.fraco; };
const capyPede = () => !capy.tamed && !player.subsolo && Math.hypot(capy.x - player.x, capy.y - player.y) < 85 && ((player.fruits > 0 && olhaCapy()) || !outraCoisa());
const temComQuem = () => canoas.empurra || !!canoas.oferta() || !!minerioPerto() || (!capy.tamed ? capyPede() : montaria.pode()) || (!player.subsolo && !!world.nearestFruitBush(player.x, player.y, 80)) || !!obras.usa(player, gameCam.yaw, abreMovel) || !!coleta.usa(player, gameCam.yaw);
// aviso de que dá para subir: olha à frente do corpo quatro vezes por segundo
let beira = null, beiraOnde = null, _beiraT = 0;
function procuraBeira(dt) {
  if ((_beiraT -= dt) > 0) return;
  _beiraT = 0.25;
  const c = Math.cos(player.angle), s = Math.sin(player.angle), livre = !semMaos() && !player.salta && !player.swimming && player.grounded !== false && !player.attack && !view.fly;
  const b = livre && beiraDeSubir(world, player, c, s, 48), t = b && sonda(world, player, c, s, 48);
  beira = b ? (t ? 'Espaço — passar por cima · E — subir' : 'Espaço ou E — subir') : null;
  if (b) beiraOnde = { x: player.x + c * (b.perto + 6), y: player.y + s * (b.perto + 6), z: player.z + b.topo + 12 };
}

// o que o E faz aqui: viver (cortar, assar, beber) ou colher; o que está solto no chão vem antes de beber
function aoAlcance() {
  const a = vida.acao(); if (a && !a.fraco) return a; // com a mata encantada, o nó de cipó vem antes de colher folha
  const c = coleta.usa(player, gameCam.yaw); return c?.solto ? c : lendas.acao() || a || c;
}

// com a capivara ao lado, o E é dela quando se olha para ela; de costas para ela, é do que está à mão. Beber sempre pode esperar
/** Corda, cipó ou paredão à frente. */
const naCorda = () => (view.fly || obras.modo || semMaos() ? null : escalada.oferta(player.angle));
const construindoJa = () => !!obras.modo || bolsa.aberta;
const olhaCapy = () => { const dx = capy.x - player.x, dy = capy.y - player.y; return dx * Math.cos(gameCam.yaw) + dy * Math.sin(gameCam.yaw) > 0.7 * Math.hypot(dx, dy); };
const semPressa = (a) => a && (!montaria.pode() || (!a.fraco && !olhaCapy()));
function interact() {
  if (montaria.ativo) { if (montaria.montado) montaria.apeia(); return; }
  if (escalada.ativo || vida.ocupado) return;
  if (canoas.aperta()) return;
  const m = minerioPerto();
  if (m) {
    if (cave.minerios.recolhe(m) > 0) { pega({ x: m.pos.x, y: m.pos.z, z: m.pos.y }); }
    else aviso('Mochila cheia', true);
    return;
  }
  if (capyPede()) {
    montaria.oferece((res) => {
    const at = toScreen(capy.x, capy.y, capy.z + 70);
    if (res === 'comeu') popups.add(at[0], at[1], `+1 confiança (${capy.trust}/3)`, { heart: true });
    else if (res === 'domada') popups.add(at[0], at[1], 'Capivara domada!', { heart: true, life: 2.2, color: '#9fd16b' });
    else if (res === 'assustou') popups.add(at[0], at[1], 'Devagar... não corra', { color: '#f29a4b' });
    else if (res === 'sem-fruta') { const s = toScreen(player.x, player.y, player.z + 95); popups.add(s[0], s[1], 'Sem frutas — colha camu-camu', { color: '#f29a4b' }); }
    });
    return;
  }
  const uso = canoas.oferta(gameCam.yaw) || movel();
  if (uso) { uso.faz(); return; }
  const bush = !player.subsolo && world.nearestFruitBush(player.x, player.y, 80); // de dentro da caverna não se colhe a moita lá de cima
  if (bush) {
    if (!mochila.cabe('camucamu')) { aviso('Mochila cheia', true); return; }
    world.pick(bush);
    player.fruits++;
    pega({ x: bush.x, y: bush.y, z: (bush.z || 0) + 46 });
    return;
  }
  const a = aoAlcance(), l = !a?.solto && naCorda(); if (l?.faz) { l.faz(); return; }
  if (!semPressa(a) && montaria.pode()) { montaria.monta(); return; }
  a?.faz(inv.vazia ? null : inv.id);
}
// o corpo de um bicho abatido não esconde o aviso de um vivo
// a onça no ataque: rosna enquanto se encolhe (o aviso), urra no salto e ofega se errou. O som vem do lado em que ela está
let tensao = 0;
function vozDaOnca() {
  let arma = 0; const { right } = gameCam.basis();
  for (const d of dinos.list) {
    if (!d.sp.aviso || d.voz === d.state) continue;
    const dx = d.x - player.x, dy = d.y - player.y, l = Math.hypot(dx, dy) || 1, v = Math.max(0, 1 - Math.max(0, l - 150) / 900), lado = 0.75 * ((dx * right[0] + dy * right[1]) / l) * Math.min(1, l / 90), tom = 0.95 + Math.random() * 0.1;
    if (d.voz === 'arma' && d.state !== 'leap') d.cala?.(); // apanhou ou desistiu: o rosnado para ali
    if (d.state === 'arma') { d.cala = som.toca('rosnado', 0.62 * v, 1, lado); if (montaria.ativo && l < 500) som.toca('latido', 0.5, tom); }
    else if (d.state === 'leap') som.toca('urro', 0.7 * v, tom, lado);
    else if (d.voz === 'leap') { som.toca('baque', 0.5 * v, 0.95, lado); if (d.state === 'cansa') d.cala = som.toca('arfa', 0.5 * v, 1, lado); }
    else if (d.voz === 'cansa') d.cala?.();
    d.voz = d.state;
  }
  for (const d of dinos.list) if (d.sp.aviso && (d.state === 'arma' || d.state === 'leap') && Math.hypot(d.x - player.x, d.y - player.y) < 700) arma = 1;
  tensao = arma; // a mata se cala na hora do bote
}
/** Pedra ou tábua embaixo do pé; nada quando é o chão da mata. */
function pisoFirme() {
  if (montaria.ativo) return null;
  if (player.subsolo) return 'pedra';
  if (player.z < world.groundZ(player.x, player.y) + 4) return null;
  let alto = -Infinity, b = null; for (const c of world.physics.bodiesNear(player.x, player.y, 60)) { const h = world.physics.alturaEm(c, player.x, player.y, player.z + 24); if (h > alto) { alto = h; b = c; } }
  return b && alto > player.z - 20 ? (b.madeira ? 'tabua' : 'pedra') : null;
}
const _olho = new THREE.Vector3();
/** De que lado da tela o bicho está, quando não está à frente de quem olha. */
const deOnde = (d) => { const c = camera.getWorldDirection(_olho), a = Math.atan2(d.y - player.y, d.x - player.x) - Math.atan2(c.z, c.x), g = Math.atan2(Math.sin(a), Math.cos(a)); return Math.abs(g) < 0.45 ? '' : Math.abs(g) > 2.2 ? ' de trás' : g > 0 ? ' da direita' : ' da esquerda'; };
function vivoPerto(r) {
  let m = null;
  for (const d of dinos.list) { if (d.dead || Math.abs((d.z || 0) - player.z) > 300) continue; const l = Math.hypot(d.x - player.x, d.y - player.y); if (l < r) { r = l; m = d; } }
  return m;
}
// tronco ao alcance do machado: o aviso fica na casca, do lado de quem joga
function arvoreAFrente() {
  const c = Math.cos(gameCam.yaw), s = Math.sin(gameCam.yaw); let melhor = null, d = 48;
  for (const q of world.streamer.propsNear(player.x, player.y, 130)) {
    if (q.kind !== 'tree' || world.cut.has(q.id) || !(q.collider > 5)) continue;
    const dx = q.x - player.x, dy = q.y - player.y, l = Math.hypot(dx, dy) || 1, r = l - q.collider;
    if (r < d && (dx * c + dy * s) / l > 0.5) { d = r; melhor = { x: q.x - (dx / l) * q.collider, y: q.y - (dy / l) * q.collider, z: (player.z || 0) + 58 }; }
  }
  return melhor;
}
const abreMovel = (tipo, movel) => bolsa.abre(tipo === 'bau' ? 'mochila' : 'fabrica', tipo === 'bau' ? movel : null);

// árvore ao alcance da mão livre: a palma encosta no tronco e fica no mesmo ponto enquanto o braço alcança
let _apT = 0;
function apoiaMao(dt) {
  const v = Math.hypot(player.vx, player.vy), l = player.weapon === 'arco' ? 1 : -1, c = Math.cos(player.angle), s = Math.sin(player.angle);
  if (semMaos() || player.attack || player.tiro?.mirando || player.salta || player.swimming || player.grounded === false || v > 150 || caveLight > 0.4) { player.apoio = null; return; }
  const ox = player.x - s * l * 10, oy = player.y + c * l * 10, oz = player.z + 66; // ombro livre
  if (player.apoio) {
    const p = player.apoio.ponto, dx = p.x * 48 - ox, dy = p.z * 48 - oy;
    if (Math.hypot(dx, dy) > 30 || dx * c + dy * s < -9 || world.cut.has(player.apoio.id)) player.apoio = null; else return;
  }
  if ((_apT -= dt) > 0) return;
  _apT = 0.12;
  let melhor = null, d = 27;
  for (const q of world.streamer.propsNear(ox, oy, 110)) {
    if (q.kind !== 'tree' || world.cut.has(q.id) || !(q.collider > 6)) continue;
    const dx = q.x - ox, dy = q.y - oy, r = Math.hypot(dx, dy) - q.collider * 0.8;
    if (r < d && dx * c + dy * s > -r * 0.3 - 4 && (-dx * s + dy * c) * l > -14) { d = r; melhor = q; }
  }
  if (!melhor) return;
  const t = combat.toca(melhor, { x: ox + c * 6, y: oy + s * 6, z: oz }, -2 - 8 * Math.abs(Math.sin(melhor.x)));
  if (Math.hypot(t.ponto.x - ox, t.ponto.z - oy) < 30) player.apoio = { ponto: t.ponto.multiplyScalar(1 / 48), normal: t.normal, id: melhor.id };
}

const avisos = new Avisos(); // avisos de ação no lugar de cada coisa (avisos.js)
let hint = '', fps = 60, fpsAcc = 0, fpsN = 0, last = performance.now(), last0 = 0, reported = false;

// O que o jogador pediu neste quadro. As teclas ficam em controles.js e as contas em andar.js; o Player só recebe a ordem.
let quer = [0, 0];
const ordens = {
  // o clique só vira golpe com arma de mão; com o arco ele atira (veja update)
  get clicked() { return controles.aperta('golpe') && !obras.modo && inv.atual.melee && !vida.ocupado && !semMaos() && !player.semArma && !player.swimming && !player.salta; },
  ordem: () => ({ dir: quer, corre: !tiro.mirando && controles.segura('corre') && vida.corre(), pula: controles.aperta('pula') && !vida.ato }),
};
let avisoLimite = 0, zoomArco = 0, zoomGrito = 0, luta = 0;

// Tronco grosso ou penhasco entre a câmera e o personagem: a câmera chega mais perto. Nada some.
/** Bicho grande no meio: a câmera para antes do corpo dele. Encostado nele, ela não tem para onde ir e segue livre. */
function bichoNaFrente(alvo, dir, d) {
  for (const b of dinos.list) {
    if (!b.pelvis || !b.chest || b.sp.cave || !(b.bodyR > 45) || Math.abs(b.x - alvo.x) > d + 400 || Math.abs(b.y - alvo.z) > d + 400) continue;
    for (const k of [-0.9, -0.45, 0, 0.25, 0.5, 0.75, 1, 1.4]) { // da base do rabo ao pescoço, mais finos nas pontas
      const r = b.bodyR * (k < -0.6 ? 0.55 : k < 0 || k > 1 ? 0.8 : 1) + 12;
      const x = b.pelvis[0] + (b.chest[0] - b.pelvis[0]) * k - alvo.x, y = b.pelvis[2] + (b.chest[2] - b.pelvis[2]) * k - alvo.y, z = b.pelvis[1] + (b.chest[1] - b.pelvis[1]) * k - alvo.z;
      const t = x * dir.x + y * dir.y + z * dir.z, fora = x * x + y * y + z * z - t * t;
      if (t > 0 && fora < r * r) d = Math.min(d, Math.max(56, t - Math.sqrt(r * r - fora))); // encostado nele, um palmo de pele fica para trás da câmera, e pele vista por dentro não se desenha
    }
  }
  return d;
}
function troncoNaFrente(alvo, dir, d) {
  const h = Math.hypot(dir.x, dir.z) || 1, ux = dir.x / h, uy = dir.z / h, L = d * h;
  let livre = L;
  for (const p of world.streamer.propsNear(alvo.x + (ux * L) / 2, alvo.z + (uy * L) / 2, L / 2 + 120)) {
    const raio = p.kind === 'cliff' ? p.foot * 0.8 : p.kind === 'tree' ? p.collider : 0;
    if (raio < 15 || world.cut.has(p.id)) continue; // árvore fina não tapa
    const dx = p.x - alvo.x, dy = p.y - alvo.z, t = dx * ux + dy * uy, lado = Math.abs(dx * uy - dy * ux);
    if (t < 0 || lado > raio) continue;
    const bate = t - Math.sqrt(raio * raio - lado * lado) - 14;
    if (bate > 0) livre = Math.min(livre, bate);
  }
  livre = Math.min(Math.max(110, livre / h), escalada.vista(alvo, dir, d)); // o paredão se mede pela malha, inclusive de cima e de baixo
  livre = bichoNaFrente(alvo, dir, livre);
  const parede = world.obras.length ? obras.raio(alvo, dir, Math.min(d, livre), (p) => p.tipo !== 'toco') : null; // dentro de casa a câmera encosta na parede
  return parede ? Math.max(38, parede.d - 12) : livre;
}

// Arco: segurar o botão puxa a corda, soltar lança. Com ele puxado, o corpo olha para a mira e o passo é curto.
const tiro = (player.tiro = new Tiro()); player.mira = new THREE.Vector3(1, 0, 0);
const _olha = new THREE.Vector3();
function puxaArco(dt, construindo) {
  const pede = controles.aperta('golpe'), naMao = !semMaos() && inv.id === 'arco' && !inv.vazia && !construindo && !vida.ocupado && !controles.calado && !player.swimming && !player.salta && !player.attack && player.hp > 0;
  if (pede && naMao && inv.flechas <= 0) combat.say('Sem flechas', player.x, player.y, player.z + 100);
  const saiu = tiro.passo(dt, { segura: controles.segura('golpe'), aperta: pede, pode: naMao && (inv.flechas > 0) && !(tiro.mirando && controles.segura('arremessa')) });
  if (saiu) {
    combat.atira(player, camera, playerMesh.corpoArco.flecha, tiro.forca);
    som.toca('vento', 0.3 + 0.2 * tiro.forca, 1.7); som.toca('madeira', 0.16, 2.1); gameCam.tranco(0.12 + 0.12 * tiro.forca);
  }
  inv.puxa = tiro.mirando ? tiro.puxa : 0;
}
// depois do passo: quem mira anda de lado e de costas sem virar o corpo
function viraParaAMira(dt) {
  if (!tiro.ativo || tiro.fase === 'baixa') { tiro.angulo = player.angle; return; }
  const d = gameCam.yaw - (tiro.angulo ?? player.angle);
  player.angle = tiro.angulo = (tiro.angulo ?? player.angle) + Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-dt * 14));
  camera.getWorldDirection(_olha); player.mira.copy(camera.position).addScaledVector(_olha, 1500).sub(_mira.set(player.x, player.z + 66, player.y)).normalize();
}
const _mira = new THREE.Vector3();

// quem é cada bicho se diz nos primeiros encontros; depois disso o pé da tela fica para o que muda
const lido = {};
function apresenta(d, texto, dt) { const t = (lido[d.kind] = (lido[d.kind] || 0) + dt); return t < (d.sp.aggressive ? 24 : 14) ? `${d.sp.nome} — ${texto}` : hint; }

function update(dt) {
  controles.le();
  if (MAOS.controle && controles.novos.size) { const s = document.getElementById('start'); if (s && !s.hidden) { s.hidden = true; controles.novos.clear(); } } // no controle não há clique para começar
  gameCam.gira(controles.olha[0] * Math.abs(controles.olha[0]) * 3.2 * dt, controles.olha[1] * Math.abs(controles.olha[1]) * 2 * dt);
  vida.pilha = 0;
  quer = vida.antes(dt, controles, paraOMundo(controles.eixo(), gameCam.basis()));
  if (controles.aperta('mapa')) gameMap.toggle();
  if (controles.aperta('imagem')) {
    qualidade.escolhe((qualidade.modo + 1) % 3);
    try { localStorage.setItem(STORE + '-imagem', qualidade.modo); } catch { /* sem armazenamento */ }
    popups.add(sw / 2, sh * 0.3, `Imagem ${MODOS[qualidade.modo]}`, { color: '#d8e4e6', life: 2 });
  }
  if (controles.aperta('mochila')) bolsa.abre('mochila');
  if (controles.aperta('fabrica')) bolsa.abre('fabrica');
  if (controles.aperta('construir') && !(bolsa.aberta && controles.novos.has(12))) bolsa.abre('constroi'); // com a tela aberta, a seta para cima do controle anda por ela
  else bolsa.comControle(controles, dt);
  player.noclip = view.fly;
  // na água o passo pesa: teto de velocidade pela profundidade (medido em piscina: com água no peito, metade do passo em terra)
  const agua = view.fly || player.subsolo || (player.z || 0) > RIO.z ? 0 : RIO.z - player.z, // a caverna fica abaixo do nível do rio, e ali não há água
     solta = controles.segura('corre') && !player.attack ? 230 : 115;
  const teto = player.swimming ? (solta > 200 ? 77 : 46) : agua > 4 ? THREE.MathUtils.lerp(230, solta > 200 ? 52 : 36, THREE.MathUtils.smoothstep(agua, 4, 50)) : 1e9;
  player.speedMul = view.fly ? 4 : lendas.ritmo * Math.min(vida.v.ritmo, teto / solta) * (tiro.mirando ? 0.55 : 1) * cambaleio.trava;
  world.update(dt, player.x, player.y);
  // golpe: na 3ª pessoa vai para onde a câmera olha; na tática, para o mouse
  // tronco ou pedra baixa no caminho: passa por cima com a mão apoiada (sozinho na corrida, insistindo ou com espaço)
  const pediuPulo = controles.aperta('pula');
  if (view.fly) { if (montaria.ativo) montaria.larga(); if (canoas.estado) canoas.larga(); if (escalada.estado) escalada.solta(); }
  escalada.mundo(dt); if (escalada.ativo && obras.modo) obras.escolhe(null);
  const noLombo = montaria.update(dt, { quer, corre: controles.segura('corre'), pula: pediuPulo }) // no lombo, quem leva o jogador é a capivara
  const montado = canoas.update(dt, { quer, corre: controles.segura('corre') && vida.corre() }) || noLombo
    || escalada.update(dt, { frente: -controles.eixo()[1], corre: controles.segura('corre'), larga: pediuPulo }); // e na corda, a escalada
  if (montado) { /* nada de salto nem escalada */ }
  else if (!player.salta && !view.fly && !vida.ocupado) tenta(world, player, dt, quer, pediuPulo);
  // alto ou largo demais para passar por cima: agarra a beirada e sobe (E sobe também no que é baixo)
  if (!montado && !player.salta && !view.fly && !vida.ocupado && (pediuPulo || (controles.aperta('interage') && !temComQuem() && !vida.acao() && !naCorda()?.faz))) escala(world, player, quer);
  procuraBeira(dt);
  if (montado) { /* já andou */ } else if (player.salta) {
    player.time += dt; if (player.running) player.lastRun = player.time;
    const fez = avanca(player, dt);
    if (fez === 'mao') { som.toca('baque', 0.3, 1.5); gameCam.tranco(0.12); }
    if (fez === 'pousa') { som.toca('baque', 0.42, 1.05); gameCam.tranco(0.3); }
  } else {
    const olhava = player.angle; cambaleio.passo(player, dt);
    player.update(dt, ordens, world, gameCam.mode === 'terceira' ? gameCam.aim(player.x, player.y) : aimAtMouse(), onStrike);
    // cambaleando sem pedir para andar, ele não dá as costas para quem mordeu
    if (cambaleio.movendo && !player.attack && Math.hypot(player.vx - cambaleio.sobra[0], player.vy - cambaleio.sobra[1]) < 25) player.angle = olhava;
  }
  if (montado || player.salta || view.fly) cambaleio.para();
  destrava.update(dt, player, quer);
  if (!montaria.ativo) { if (!escalada.ativo) viraParaAMira(dt); capy.update(dt, world, player); montaria.separa(); }
  montaria.segueBoca();
  if (world.calma > 0) world.calma -= dt;
  noite.update(dt);
  const dinoEvents = [];
  dinos.update(dt, player, dinoEvents);
  // por último, depois de tudo que move o jogador (passo, salto, empurrão de bicho)
  montaria.acerta(); escalada.acerta();
  avisoLimite = dentroDoMapa(player) | (montaria.ativo && dentroDoMapa(capy)) ? 2 : Math.max(0, avisoLimite - dt);
  canoas.acerta();
  if (avisoLimite === 2 && player.salta) player.salta = null;
  vozDaOnca();
  for (const ev of dinoEvents) {
    // mordida: dano e empurrão; sem vida, acorda de volta no acampamento
    const d = ev.dino, s = toScreen(player.x, player.y, player.z + 95);
    player.hp = Math.max(0, player.hp - d.sp.bite);
    const kx = player.x - d.x, ky = player.y - d.y, kl = Math.hypot(kx, ky) || 1;
    player.attack = null;
    montaria.apanha(kx / kl, ky / kl); canoas.apanha(kx / kl, ky / kl); escalada.solta(60);
    empurrado(kx / kl, ky / kl, 1, Math.min(1.3, 0.6 + d.sp.bite / 40));
    som.toca('carne', 0.7, 0.8); gameCam.tranco(0.9);
    popups.add(s[0], s[1], `-${d.sp.bite} ${d.sp.nome}!`, { color: '#e2553d' });
    noite.mordeu(d);
    if (player.hp <= 0) {
      for (const o of noite.rondas) noite.vaiEmbora(o);
      d.angry = 0; d.medo = 25; d.target = d.home; d.setState('walk', 20); // e o bicho larga a caça, senão atacava quem acabou de acordar
      desmaia('Você desmaiou');
    }
  }
  vida.update(dt, world.time); // gestos, fogo, peixes e o estado do corpo; a vida só volta com ele alimentado
  if (controles.aperta('interage')) interact();
  if (controles.aperta('desmonta') && !construindoJa() && !semMaos()) naCorda()?.recolhe?.();
  const construindo = !!obras.modo; // vale o quadro inteiro: o clique que sai do modo não arremessa a lança
  if (construindo) {
    if (controles.aperta('golpe')) obras.coloca();
    if (controles.aperta('gira')) obras.gira(1);
    if (input.clicked2 || controles.aperta('volta') || player.swimming || player.subsolo) obras.escolhe(null);
  }
  const desmonta = controles.segura('desmonta') && !vida.ocupado && !semMaos() ? obras.desmonta(dt, camera, player, (id, n) => { const sobra = recebe(id, n); if (sobra) coleta.larga(id, sobra); }) : ((obras.tDesmonta = 0), null);
  bolsa.modo(obras.modo, obras.alvo.motivo, desmonta);
  bolsa.update(dt); coleta.update(dt);
  if (aberto && !chegada && !player.salta && !view.fly && (player.swimming || player.grounded !== false)) { firme.x = player.x; firme.y = player.y; firme.z = player.z; firme.gruta = !!player.subsolo; }
  // itens: 1–6 trocam; com o arco, o clique atira
  inv.update(controles);
  player.weapon = inv.id;
  puxaArco(dt, construindo);
  // lança: botão direito (com o mouse preso) ou F arremessa; quem fica sem ela faz outra com madeira ou vai buscar
  player.semArma = inv.vazia && !(player.attack && player.attack.golpe === ARREMESSO && !player.attack.hit);
  if (inv.id === 'lanca' && inv.lancas > 0 && !construindo && !semMaos() && !player.attack && !player.swimming && controles.aperta('arremessa')) player.attack = { t: 0, hit: false, aim: gameCam.yaw, golpe: ARREMESSO, anda: ARREMESSO.avanca * 48 };
  const at = player.attack;
  if (at && at.golpe && !at.zuniu && at.t > at.golpe.toca - 0.13) { at.zuniu = true; som.toca('vento', inv.id === 'lanca' ? 0.24 : 0.34, { machado: 0.75, picareta: 0.8, tocha: 0.65, facao: 1.15, lanca: 1.4 }[inv.id] || 0.95); }
  apoiaMao(dt);
  combat.impactos.gruta = player.subsolo;
  combat.update(dt, player);
  for (const ev of combat.events) { const s = toScreen(ev.x, ev.y, ev.z); popups.add(s[0], s[1], ev.texto, { color: ev.cor }); }
  combat.events.length = 0;
  popups.update(dt);

  // o que se faz com a tecla aparece no próprio lugar da coisa; o pé da tela fica para os recados
  let uso, linha;
  avisos.limpa();
  const dCapy = Math.hypot(capy.x - player.x, capy.y - player.y);
  hint = montaria.ativo ? montaria.dica() : escalada.ativo ? escalada.dica() : semMaos() ? canoas.dica() : player.semArma ? (inv.id === 'lanca' ? 'Recolha a lança (chegue perto) ou faça outra (C)' : 'Mãos vazias') : inv.id === 'lanca' && !player.attack ? 'Clique — estocada · botão direito ou F — arremessar' : inv.id === 'tocha' ? tocha.dica : inv.id === 'arco' && inv.flechas > 0 && !tiro.ativo ? 'Segure o clique para puxar o arco, solte para lançar' : '';
  if (semMaos()) uso = null;
  else if (capy.state !== 'flee' && capyPede()) { if (!vida.ocupado) avisos.poe(player.fruits > 0 ? 'E — oferecer camu-camu' : 'Você precisa de camu-camu (moitas com frutinhas vermelhas)', { x: capy.x, y: capy.y, z: (capy.z || 0) + 44, anda: true }); }
  else if (!vida.ocupado && (uso = minerioPerto())) avisos.poe(`E — recolher ${ITENS[uso.tipo].nome.toLowerCase()}`, { x: uso.pos.x, y: uso.pos.z, z: uso.pos.y + 16 });
  else if (!vida.ocupado && (uso = canoas.oferta(gameCam.yaw) || movel())) avisos.poe(uso.texto, uso.onde);
  else if (tiro.mirando) uso = null; // com a corda puxada, aviso de colher só disputa o olhar com o alvo
  else if (!player.subsolo && (uso = world.nearestFruitBush(player.x, player.y, 80))) avisos.poe('E — colher camu-camu', { x: uso.x, y: uso.y, z: (uso.z || 0) + 44 });
  else if (!vida.ocupado && !(uso = aoAlcance())?.solto && (linha = naCorda())?.faz) avisos.poe(linha.texto, linha.onde); // mesma ordem de interact()
  else if (!vida.ocupado && semPressa(uso)) avisos.poe(uso.texto, uso.onde);
  else if (linha) avisos.poe(linha.texto, linha.onde);
  else if (montaria.pode()) avisos.poe(MONTAR, { x: capy.x, y: capy.y, z: (capy.z || 0) + 46, anda: true });
  else if (uso) avisos.poe(uso.texto, uso.onde);
  const veio = !semMaos() && player.subsolo && cave.ready && !player.attack && !vida.ocupado && cave.minerios.naFrente(player.x, player.y, player.z, player.angle, 104);
  { const m = !vida.ocupado && lendas.pista(); if (m) avisos.poe(m.texto, m.onde); }
  if (veio) { const nome = ITENS[veio.tipo].nome; avisos.poe(inv.id === 'picareta' && !inv.vazia ? `Clique — quebrar ${nome.toLowerCase()}` : mochila.conta('picareta') ? `${nome}: pegue a picareta na mão` : nome + ': precisa de uma picareta', { x: veio.pos.x + veio.n[0] * veio.r, y: veio.pos.z + veio.n[1] * veio.r, z: veio.pos.y + veio.r + 8 }); }
  if (!semMaos() && inv.id === 'machado' && !inv.vazia && !player.attack && !player.swimming && !player.subsolo) { const q = arvoreAFrente(); if (q) avisos.poe('Clique — cortar', q); }
  // com algo para pegar ao lado, o E é dele e só o Espaço sobe
  if (beira && !player.salta && !vida.ocupado) avisos.poe(uso || capyPede() || montaria.pode() ? beira.replace(' ou E', '').replace(' · E — subir', '') : beira, beiraOnde);
  const noBote = dinos.list.find((d) => !d.dead && ['arma', 'leap', 'cansa'].includes(d.state) && Math.abs((d.z || 0) - player.z) < 300 && Math.hypot(d.x - player.x, d.y - player.y) < 700); // passa na frente da cutia que está mais perto e do recado da caverna
  if (!noBote && cave.ready && !inCaveHint() && Math.hypot(player.x - cave.mouth.x, player.y - cave.mouth.y) < cave.size * 0.9) hint = 'Caverna — entre pelo arco (a tocha acende sozinha)';
  else {
    const d = noBote || vivoPerto(700);
    if (d) hint = d.state === 'arma' || d.state === 'leap' ? `${d.sp.nome} vai saltar${deOnde(d)} — ${montaria.ativo ? 'galope' : 'corra'} para o lado!` : d.state === 'cansa' ? `${d.sp.nome} errou o bote e está sem fôlego — ${montaria.ativo ? 'fuja' : 'ataque'} agora!` : d.state === 'charge' ? `${d.sp.nome} vem para cima de você!` : d.state === 'ronda' ? noite.recado(d, Math.hypot(d.x - player.x, d.y - player.y)) : d.state === 'stalk' || d.state === 'retreat' ? `${d.sp.nome} está te rodeando...` : d.angry > 0 && !d.sp.presa ? `${d.sp.nome} está ${d.sp.ele ? 'furioso' : 'furiosa'}!` : apresenta(d, d.sp.presa ? 'caça arisca, ouve longe quem corre. Chegue andando.' : d.sp.aggressive ? 'carnívoro, fique longe.' : 'herbívoro, só ataca se for atacado.', dt);
  }

  // pescar, descansar e comer: o que tem lugar aparece nele; o recado sem lugar cede a vez ao predador
  const extra = vida.dica();
  if (extra?.onde) avisos.poe(extra.texto, extra.onde);
  else if (extra && !noBote && !vivoPerto(700)?.sp.aggressive) hint = extra.texto;
  if (extra?.fisga && !noBote) hint = '';
  { const l = !noBote && lendas.recado(); if (l) hint = l; }
  if (noBote) avisos.limpa(); // na hora do bote, só o aviso dela na tela
  avisos.poe(hint);
  if (obras.modo || bolsa.aberta) avisos.limpa();
  if (avisoLimite > 0) avisos.poe('Fim do mapa: daqui para a frente a mata não tem passagem');

  // câmera 3/4 a 45° (sudeste olhando para noroeste), segue suave
  gameCam.corpo(dt, { fase: (montaria.ativo ? capyMesh.body?.quatro?.fase || 0 : playerMesh.fase || 0) + 0.15, veloc: player.swimming || (montaria.ativo && capy.swimming) || canoas.ativo ? 0 : Math.hypot(player.vx || 0, player.vy || 0) * (montaria.ativo ? 0.75 : 1), vz: player.vz || 0, chao: player.grounded !== false });
  zoomArco += ((tiro.mirando ? tiro.puxa : 0) - zoomArco) * (1 - Math.exp(-dt * 9));
  zoomGrito += ((lendas.zoom || 0) - zoomGrito) * (1 - Math.exp(-dt * 3)); // o Mapinguari se ergue: a vista fecha um pouco nele
  const fov = gameCam.mode === 'terceira' ? gameCam.fov * (1 - 0.13 * Math.max(zoomArco, zoomGrito)) : 32;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  gameCam.follow(dt, player.angle, Math.hypot(player.vx || 0, player.vy || 0) > 20);
  // dentro da caverna: o terreno é o teto (não empurra a câmera) e a rocha limita a distância
  const inCave = cave.ready && cave.inside(player.x, player.y, player.z);
  player.subsolo = inCave; // na caverna, estar abaixo do nível do rio não é estar na água
  const naBoca = cave.ready && Math.hypot(player.x - cave.mouth.x, player.y - cave.mouth.y) < cave.size * 1.6;
  gameCam.collide = inCave ? (t, dir, d) => cave.rayFree(t, dir.normalize(), d) : naBoca ? (t, dir, d) => cave.rayFree(t, dir.normalize(), d) : troncoNaFrente;
  gameCam.duro = inCave || naBoca; // rocha não se atravessa nem por um instante
  vida.camera(dt, gameCam); escalada.camera(dt, gameCam);
  { const T = vida.tontura(), F = lendas.tontura(), a = T[0] + F[0], b = T[1] + F[1]; gameCam.yaw += a - (vida.gx || 0); gameCam.pitch += b - (vida.gy || 0); vida.gx = a; vida.gy = b; }
  gameCam.porOmbro(canoas.ativo || montaria.ativo || inCave ? 0 : lendas.ombro || (tiro.mirando || tiro.fase === 'solta' ? 32 : 0), dt, tiro.ativo && !lendas.ombro ? 6 : lendas.ombro || lendas.vem ? 1.8 : 3.5); // de arco puxado, a cabeça de quem joga tapava a mira
  gameCam.update(dt, player.x, player.y, player.z + montaria.alto + canoas.alto, inCave ? () => -1e9 : (x, y) => world.groundZ(x, y)); // por cima do rio, a câmera fica fora d'água
  camera.updateMatrixWorld(); obras.yaw = gameCam.yaw; obras.update(dt, player, camera);
  molha(CLIMA.molhado * (1 - caveLight));
  tempo.update(dt, player, camera, caveLight);
  rio.update(); CLIMA.estiagem = rio.estiagem;
  caveLight = cave.update(dt, player, lightRefs);
  // dentro da caverna o céu não aparece por nenhuma fresta
  const mostra = caveLight < 0.5 || world.pool.ensaio > 0; // quem abre o jogo salvo lá dentro também prepara céu e água, senão a primeira saída travava
  sky.mesh.visible = mostra;
  scene.environmentIntensity = (1 - 0.9 * caveLight) * tempo.brilho;
  water.mesh.visible = mostra;
  if (pocasMesh) pocasMesh.visible = CLIMA.molhado > 0.03 && caveLight < 0.5;
  // na gruta o fundo é escuro
  scene.background = caveLight < 0.5 ? SKY.horizon : FUNDO_GRUTA;
  renderer.toneMappingExposure = 2.3; // a adaptação à luz é medida na imagem (pos.js)
  target.copy(gameCam.target);
  sky.update(world.time, camera);
  // sombra: a cada 2 quadros, com o centro preso na grade de texels (sombra não treme ao andar)
  if (view.shadows && (quadro++ & 1) === 0) {
    const tx = LARGURA / MAPA;
    _sx.set(-SUN_DIR.z, 0, SUN_DIR.x).normalize();
    _sy.crossVectors(SUN_DIR, _sx);
    const a = Math.round(target.dot(_sx) / tx) * tx - target.dot(_sx), b = Math.round(target.dot(_sy) / tx) * tx - target.dot(_sy);
    sun.target.position.copy(target).addScaledVector(_sx, a).addScaledVector(_sy, b);
    sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 1800);
    renderer.shadowMap.needsUpdate = true;
    if (world.pool.ensaio === 2 && pinta) sombrasDoEnsaio++;
  }
  atualizaLuz(hemi, sun);
  // a qualidade automática muda o detalhe aos poucos: de uma vez, um anel inteiro da mata trocaria junto
  world.pool.detalhe += Math.max(-0.04 * dt, Math.min(0.04 * dt, qualidade.detalhe - world.pool.detalhe));
  world.pool.cull(camera, dt);
  // círculo livre em volta do personagem na tela (em pixels do buffer)
  {
    const pr = renderer.getPixelRatio(), v = _sx.set(player.x, player.z + 50, player.y), prof = v.distanceTo(camera.position);
    v.project(camera);
    VISTA.uAlvo.value.set((v.x * 0.5 + 0.5) * sw * pr, (v.y * 0.5 + 0.5) * sh * pr, ((95 / prof) * sh * pr) / (2 * Math.tan((camera.fov * Math.PI) / 360)), gameCam.mode === 'terceira' && !view.semRecorte && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 ? prof - (canoas.ativo ? 110 : montaria.ativo ? 82 : 45) : 0);
    // mata fechada: o que está no caminho da vista se curva
    const quer = gameCam.mode === 'terceira' && !view.semRecorte && caveLight < 0.4 ? 1 : 0, V = VISTA.uVista.value;
    if (player.attack?.alvo?.tipo === 'bicho' || VISTA.uLenda.value.w > 0.3) luta = 2.5; else luta = Math.max(0, luta - dt); // brigando, a planta colada no corpo também sai da frente
    const forca = quer * (luta > 0 ? 2 : 1);
    V.set(gameCam.target.x, gameCam.target.y + 6, gameCam.target.z, V.w + (forca - V.w) * (1 - Math.exp(-dt * 3)));
  }
  updateWind(world.time);
  canoas.mascara(player.x, player.y);
  water.update(player.x, player.y, 2, canoas.ativo ? null : player);
  waterfall.update(dt, water);
  // bichos também abrem a mata por onde passam
  if (Math.hypot(capy.x - player.x, capy.y - player.y) < 300) encosta(capy, capy.x, capy.y, capy.z, 16);
  for (const d of dinos.list) if (d.pelvis && Math.hypot(d.x - player.x, d.y - player.y) < 340) encosta(d, d.pelvis[0], d.pelvis[1], d.z, Math.min(44, (d.bodyR || 40) * 0.7));
  // na água, o corpo abre caminho entre as vitórias-régias
  if (!canoas.ativo && !player.subsolo && !view.fly && player.z < RIO.z + 8) {
    const c = Math.cos(player.angle) * 30, n = Math.sin(player.angle) * 30, [vx, vy] = [player.vx || 0, player.vy || 0], nada = player.swimming && Math.hypot(vx, vy) > 25;
    for (const k of nada ? [-1, 0, 1] : [0]) regias.corpo(player.x + c * k, player.y + n * k, nada ? 22 : player.swimming ? 30 : 20, vx, vy);
  }
  if (capy.z < RIO.z + 8 && Math.hypot(capy.x - player.x, capy.y - player.y) < 400) regias.corpo(capy.x, capy.y, 18);
  for (const d of dinos.list) if (d.z < RIO.z + 8 && Math.hypot(d.x - player.x, d.y - player.y) < 400) regias.corpo(d.x, d.y, Math.min(50, d.bodyR || 25));
  for (const c of canoas.empurraFolhas(player.x, player.y)) regias.corpo(...c);
  regias.update(dt, player.x, player.y);
  grass.update(player.x, player.y, player.z, player.swimming || player.subsolo || levado() ? null : playerMesh.passo);
  trails.update(dt, world.time, player.x, player.y);
  fish.gente = canoas.ativo || player.subsolo || player.z > RIO.z - 6 ? null : { x: player.x, y: player.y, r: player.swimming ? 34 : 16 };
  fish.update(dt, world.time, player.x, player.y);
  if (!dinos.segura) harpia.update(dt, player, caveLight < 0.5, gameCam.yaw);
  for (const ev of harpia.eventos) if (ev.som && som.ac) som.toca(ev.som, 0.6 * Math.max(0, 1 - harpia.P.distanceTo(camera.position) / 4300), 0.96 + Math.random() * 0.08);
  campfire.update(dt, world.time, camera, sh);
  tocha.update(dt); lendas.update(dt, world.time);
  incendio.update(dt, world.time, camera, sh, caveLight);
  capyMesh.update(capy, world, dt); // antes da pessoa: montada, ela se apoia no lombo deste quadro
  montaria.pose(); canoas.pose(dt);
  playerMesh.update(player, dt);
  gameMap.update(dt, player);
  camera.updateMatrixWorld();
  chuva.update(dt, world.time, camera, sh, caveLight < 0.4, qualidade.detalhe);
  if (som.ac) {
    const w = waterfall.base || [1e6, 1e6], dx = w[0] - player.x, dy = w[1] - player.y, dq = Math.hypot(dx, dy) || 1, { right } = gameCam.basis();
    som.update(dt, { gruta: caveLight, susto: Math.max(noite.perto, tensao, lendas.quieto), queda: [dq, (dx * right[0] + dy * right[1]) / dq], fase: montaria.ativo ? capyMesh.body?.quatro?.fase || 0 : playerMesh.fase || 0, andando: Math.hypot(player.vx || 0, player.vy || 0) > 25 && player.grounded !== false && !player.swimming && !canoas.ativo && !(montaria.ativo && (capy.swimming || capy.grounded === false)), correndo: Math.hypot(player.vx || 0, player.vy || 0) > 180,
      piso: () => pisoFirme() || (world.nivelPoca(player.x, player.y) || world.field.A(player.x, player.y) < 3 ? 'agua' : world.field.ground(player.x, player.y, 0, {}).lama > 0.35 ? 'lama' : 'folha') });
  }
}

let tAviso = 0;
function drawOverlay() {
  const agora = performance.now(), dtAviso = Math.min(0.1, (agora - tAviso) / 1000); tAviso = agora;
  const dpr = hud.width / sw;
  hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  hctx.clearRect(0, 0, sw, sh);
  const dCapy = Math.hypot(capy.x - player.x, capy.y - player.y);
  if (!capy.tamed && dCapy < 240) {
    const [x, y, ok] = toScreen(capy.x, capy.y, capy.z + 62);
    if (ok) for (let i = 0; i < 3; i++) drawHeart(hctx, x - 16 + i * 16, y, 0.75, i < capy.trust);
  }
  popups.draw(hctx);
  drawHud(hctx, sw, sh, { player, capy, hint: '', fps, showFps: true, teclas: MAOS.controle ? 'X pegar e usar · Start mochila · Y fabricar · ▲ construir' : 'E pegar e usar · Tab mochila · C fabricar · B construir' });
  // o que a placa está desenhando de verdade: serve para saber por que a imagem borrou
  const b = renderer.domElement, linha = (t, y, cor) => { hctx.font = '12px system-ui, sans-serif'; hctx.textAlign = 'right'; hctx.lineWidth = 3; hctx.lineJoin = 'round'; hctx.strokeStyle = 'rgba(12,10,6,0.75)'; hctx.strokeText(t, sw - 14, y); hctx.fillStyle = cor; hctx.fillText(t, sw - 14, y); };
  let y = sw < 760 ? 128 : 42; // janela estreita: embaixo do quadro de vida
  const semPlaca = qualidade.integrada ? ['Vídeo integrado, não a placa dedicada.', 'No Windows: Configurações, Sistema, Tela,', 'Elementos gráficos, este aplicativo,', 'Alto desempenho. Depois abra de novo.'] : [];
  linha(`${b.width} × ${b.height} · imagem ${MODOS[qualidade.modo]} (G muda)`, y, 'rgba(244,234,210,0.85)');
  for (const t of [qualidade.nome, salvo.onde && `progresso salvo ${salvo.onde}`, ...semPlaca]) if (t) linha(t, (y += 16), qualidade.integrada ? '#f29a4b' : 'rgba(244,234,210,0.6)');
  hctx.textAlign = 'left';
  const pe = toScreen(player.x, player.y, player.z || 0), cabeca = toScreen(player.x, player.y, (player.z || 0) + 92), l = (pe[1] - cabeca[1]) * 0.24;
  avisos.desenha(hctx, sw, sh, dtAviso, dpr, toScreen, pe[2] ? [pe[0] - l, pe[0] + l, cabeca[1], pe[1]] : null);
  inv.draw(hctx, sw, sh);
  vida.desenha(hctx, sw, sh);
}

// desmaiou: tudo escurece e volta aos poucos, já no acampamento
const breu = document.createElement('div');
breu.style.cssText = 'position:fixed;inset:0;z-index:4;background:#000;opacity:0;pointer-events:none';
document.body.append(breu);
function desmaio() {
  breu.getAnimations().forEach((a) => a.cancel());
  breu.animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: 2200, easing: 'ease-out' });
}

/** A montaria acha o caminho até perto de quem estava nela. */
function traCapivara() { [capy.x, capy.y] = world.findSpawn(player.x + 90, player.y + 60); capy.z = world.groundZ(capy.x, capy.y); capy.vx = capy.vy = capy.vz = 0; }

// caiu numa fenda sem saída: pisca e volta ao último lugar aberto (destrava.js)
const destrava = new Destrava(world, (l) => {
  const junto = montaria.ativo; montaria.larga(); canoas.larga(); escalada.solta(); player.escalada = null;
  Object.assign(player, { x: l.x, y: l.y, z: l.z, vx: 0, vy: 0, vz: 0, attack: null }); cambaleio.para();
  if (junto) traCapivara();
  breu.getAnimations().forEach((a) => a.cancel());
  breu.animate([{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' });
  aviso('Você ficou preso nas pedras e voltou para onde dava para andar');
});

function desmaia(motivo) {
  const junto = montaria.ativo; montaria.larga(); canoas.larga(); escalada.solta(); player.escalada = null;
  const lar = obras.lar; // a rede marcada como lar; sem ela, o acampamento
  if (lar) { const e = lar.m.elements; player.x = lar.x + (e[8] / 48) * 44; player.y = lar.y + (e[10] / 48) * 44; player.z = lar.z + 2; }
  else acampa();
  if (junto) traCapivara();
  player.hp = player.maxHp; bolsa.fecha(); obras.escolhe(null);
  player.vx = player.vy = 0; player.dor = null; player.attack = player.salta = null; cambaleio.para(); // acorda parado: o empurrão da mordida ainda o arrastava
  vida.aoDesmaiar();
  for (const o of noite.rondas) noite.vaiEmbora(o);
  desmaio();
  vida.avisa(motivo + (lar ? ' e acordou na rede' : ' e acordou no acampamento'), '#f29a4b', 3);
}

let sombrasDoEnsaio = 0;
let aberto = false, pinta = false; // na abertura nada é desenhado até os shaders ficarem prontos: desenhar antes os compilava um por um, com o jogo parado
function frame(now) {
  requestAnimationFrame(frame);
  if (!sw || !sh) { last = now; return; }
  try {
    // o relógio do requestAnimationFrame pode começar antes do performance.now(): nunca negativo
    const dt = tempoDoQuadro(now - last);
    fpsAcc += now - last;
    fpsN++;
    last = now;
    if (aberto) qualidade.mede(now - (last0 || now)); // durante a abertura os quadros não valem
    if (aberto) salvo.update((now - (last0 || now)) / 1000); // tempo do relógio: com o jogo lento, grava igual
    last0 = now;
    if (fpsAcc > 500) { fps = (fpsN * 1000) / fpsAcc; fpsAcc = 0; fpsN = 0; }
    if (chegada) segura();
    update(dt);
    if (!pinta) { scene.updateMatrixWorld(); input.endFrame(); return; }
    qualidade.inicio();
    pos.render(scene, camera, { dt, t: world.time, chao: player.z, nevoa: scene.fog.color, vento: windUniforms.uWindDir.value, gruta: caveLight, nivel: qualidade.n - 1 }); // os reflexos caros saem antes de a imagem borrar
    qualidade.fim();
    drawOverlay();
    input.endFrame();
    Object.assign(stats, { fps, chunks: world.streamer.chunks.size, fila: world.streamer.stats.queue, msChunk: world.streamer.stats.ms, draws: renderer.info.render.calls });
  } catch (err) {
    if (!reported) { reported = true; console.error(err); window.__showError?.(String(err.stack || err)); }
  }
}
requestAnimationFrame(frame);
dinos.segura = true;
scene.add(moldeDeRaiz());
cargas.push(new Promise((r) => setTimeout(r, 0)).then(() => { som.inicia(); if (tempo.trovao.ctx) tempo.trovao.prepara(); }));
abertura({
  renderer, scene, camera, alvo: () => pos.ajusta(), cargas, passes: () => pos.passes(camera),
  ensaio: (n) => { world.pool.ensaio = n; combat.ensaia(n); lendas.ensaia(n); world.pool.view.x = 1e9; campfire.ensaio = n === 2; if (n === 2) pinta = true; return Math.min(world.pool.ensaiados, sombrasDoEnsaio < 3 ? 4 : 9); }, // só termina (5) depois de três mapas de sombra completos: com um só, às vezes faltava um shader, que nascia na caverna
}).then(() => {
  aberto = pinta = true; dinos.segura = false;
  // em computador lento a abertura desiste de esperar antes de tudo carregar; quem tem lugar salvo fica nele até o chão existir
  Promise.race([Promise.allSettled(cargas), new Promise((r) => setTimeout(r, 90000))]).then(() => { chega(); if (salvo.achou) aviso('Seu jogo continua de onde parou'); });
});

window.__game = { lendas, escalada, canoas, rio, RIO, poeNivel, tocha, incendio, destrava, montaria, harpia, noite, vida, avisos, regias, get chegando() { return !!chegada; }, escala, mochila, obras, coleta, bolsa, salvo, controles, input, imagem, chuva, pos, som, tempo, CLIMA, tempoSettings, capyMesh, playerMesh, qualidade, cave, inv, combat, waterfall, dinos, fish, gameCam, sky, grass, grassSettings, windSettings, water, trails, campfire, gameMap, world, player, capy, camera, renderer, scene, view, params, get fps() { return fps; } };
window.__game.ponto = criaPonto(window.__game); // pontos de foto fixos (antes e depois)
