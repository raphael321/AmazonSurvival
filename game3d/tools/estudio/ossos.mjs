// Lista ossos, animações e materiais de um .glb: node tools/estudio/ossos.mjs www/assets/bicho-onca.glb
import { readFileSync } from 'node:fs';
for (const f of process.argv.slice(2)) {
  const b = readFileSync(f), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  const pai = {};
  j.nodes.forEach((n, i) => (n.children || []).forEach((c) => (pai[c] = i)));
  console.log(f, '\n ossos:', j.skins?.[0].joints.map((i) => `${j.nodes[i].name}<${j.nodes[pai[i]]?.name ?? '-'}`).join('  '));
  console.log(' animações:', j.animations?.map((a) => a.name).join(', ') || 'nenhuma', '| malhas:', j.meshes.map((m) => m.name + ' ' + m.primitives.map((p) => j.accessors[p.indices].count / 3 + 't ' + Object.keys(p.attributes)).join('+')).join('; '));
}
