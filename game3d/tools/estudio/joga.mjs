// Joga um trecho: PORTA=9333 node tools/estudio/joga.mjs <pasta das fotos> <arquivo.js ou ->. O arquivo roda dentro da página, com B (o jogador) e g (o jogo).
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
const { chromium } = createRequire(process.env.PLAYWRIGHT + '/x.js')('playwright');
const [saida, arq] = process.argv.slice(2);
const b = await chromium.connectOverCDP('http://127.0.0.1:' + (process.env.PORTA || 9333)), p = b.contexts().flatMap((c) => c.pages()).find((q) => q.url().includes('127.0.0.1'));
if (process.env.LIB || !(await p.evaluate(() => !!window.__bot))) await p.evaluate(await readFile(new URL('./joga-lib.js', import.meta.url), 'utf8'));
const fonte = arq === '-' ? await new Promise((r) => { let s = ''; process.stdin.on('data', (d) => (s += d)).on('end', () => r(s)); }) : await readFile(arq, 'utf8');
const t = Date.now();
const r = await p.evaluate(async (s) => { const A = Object.getPrototypeOf(async function () {}).constructor; let v; try { v = await new A('B', 'g', 'P', 'W', 'dorme', s)(__bot, __game, __game.player, __game.world, (ms = 30) => new Promise((r) => setTimeout(r, ms))); } catch (e) { v = 'FALHOU ' + e.stack; } __bot.solta(); return __bot.sai() + (v === undefined ? '' : '\n>> ' + (typeof v === 'string' ? v : JSON.stringify(v))); }, fonte);
console.log(r, `\n(${((Date.now() - t) / 1000).toFixed(0)} s)`);
for (const [nome, u] of await p.evaluate(() => __bot.fotos.splice(0))) await writeFile(`${saida}/${nome}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
process.exit();
