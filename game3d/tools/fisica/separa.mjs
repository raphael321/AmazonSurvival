// Separa o Rapier (Apache 2.0) em código (src/vendor/rapier.js) e motor (www/assets/rapier.wasm). O pacote "compat"
// traz o motor como texto dentro do código, um terço maior e lido junto com o jogo; assim ele vem à parte.
// Versão 0.19.3 de propósito: a 0.21.0 pesa o dobro por causa de corpos moles, que não usamos.
// Uso: npm pack @dimforge/rapier3d-compat@0.19.3, descompactar e: node tools/fisica/separa.mjs <pasta package>
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), de = process.argv[2];
let js = readFileSync(path.join(de, 'rapier.mjs'), 'utf8');
const a = js.indexOf('"AGFzbQ'), b = js.indexOf('"', a + 1) + 1, ini = js.lastIndexOf('function dg(', a), chama = js.slice(ini, a), fim = js.indexOf('.buffer', b);
if (a < 0 || ini < 0 || fim < 0 || fim - b > 20) throw new Error('o pacote mudou: conferir a mão ' + chama + js.slice(b, b + 60));
if (!Buffer.from(js.slice(a + 1, b - 1), 'base64').equals(readFileSync(path.join(de, 'rapier_wasm3d_bg.wasm')))) throw new Error('o motor embutido não é o do arquivo');
// init() passa a receber os bytes do motor
js = js.slice(0, ini) + chama.replace('dg()', 'dg(motor)').replace(/xA\([^(]*\($/, 'xA({module_or_path:motor}') + js.slice(fim + 7);
js = js.replace(/\/\/# sourceMappingURL.*/, '');
writeFileSync(path.join(raiz, 'src/vendor/rapier.js'), '// Rapier 0.19.3, https://rapier.rs, Apache License 2.0 (texto em www/assets/rapier-LICENSE.txt). Feito por tools/fisica/separa.mjs: não editar à mão.\n' + js);
copyFileSync(path.join(de, 'rapier_wasm3d_bg.wasm'), path.join(raiz, 'www/assets/rapier.wasm'));
