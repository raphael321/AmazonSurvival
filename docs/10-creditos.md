# 10 — Créditos de materiais de terceiros

Salvo indicação, tudo abaixo é **CC0** (domínio público): uso comercial liberado, sem obrigação de crédito. Listado para rastreio.

- **Poly Haven** (polyhaven.com), texturas: leaves_forest_ground, forest_leaves_03, brown_mud, aerial_beach_01, mossy_rock, grass_ground, palm_tree_bark, palm_bark, tree_bark_03, jolcham_oak_bark_01.
- **Poly Haven**, modelos escaneados: anthurium_botany_01, calathea_orbifolia_01, fern_02, potted_plant_02, pachira_aquatica_01, rock_moss_set_02, dead_tree_trunk, dead_tree_trunk_02, boulder_01.
- **Poly Haven**, céu: kloofendal_48d_partly_cloudy_puresky (só no Unity; no navegador o céu é calculado).
- **ambientCG** (ambientcg.com), folhas do atlas: séries Foliage e LeafSet (lista em `game3d/tools/blender/atlas.py`).

Os modelos do Raphael feitos na Tripo seguem a licença daquela conta: conferir o uso comercial antes de vender.

## Projeto Unity (`unity/`)

- **Poly Haven**, texturas a mais: brown_planks_03, reed_roof_03, brown_mud_leaves_01.
- **MakeHuman / MPFB** (static.makehumancommunity.org), CC0: corpo, peles (young_african, young_asian, young_caucasian_male, cutoff3d_indian_female_skin), olhos, sobrancelhas, cílios, cabelos (short01, short04, long01, afro01, ponytail01, braid01), roupas (toigo: camiseta, tricô, calça, botina, luvas, regata; male_casualsuit01 e 05; male_worksuit01; shoes05; fedora01; aethelraed cloche; cortu cargo e short; rehmanpolanski viking_boots e beard_viking).
  - Nos itens de *cortu* e *rehmanpolanski*, o autor declara CC0 no arquivo da peça e no catálogo, mas o `.obj` traz o cabeçalho padrão do exportador antigo (AGPL3). Vale confirmar com os autores antes do lançamento.
  - Evitados por só terem AGPL3 no arquivo: culturalibre_hair_01 e 02, wdg_scruffy_beard.
- **CMU Graphics Lab Motion Capture Database** (mocap.cs.cmu.edu): movimentos do personagem. Uso livre, inclusive em produto comercial; não pode revender os dados de captura em si. Crédito sugerido: "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217."
- **Unity**: arquivos de `Assets/Settings` vêm do modelo HDRP da Unity (licença de pacote da Unity, só para uso com o Unity).
- **Feitos por script neste projeto** (`unity/tools/blender/`): árvores e palmeiras, kit de casa, móveis, ferramentas, tucunaré e ícones.

### Sons (`unity/Assets/AmazonSurvival/Sons`)

Lista completa, com item, arquivo e licença de cada gravação, em `unity/tools/sons/fontes.json`. Todas vêm do archive.org.

- **The Designer's Choice UCS Collection**, Nicholas A. Judy: CC0. Os itens *Footsteps* e *food-drink* não têm o campo de licença preenchido; o texto deles libera uso pessoal e comercial, com crédito opcional.
- **radio aporee ::: maps** (aporee.org/maps), gravações marcadas como domínio público (Public Domain Mark 1.0) por quem enviou:
  - Amazônia: Tambopata, no Peru (Thijs Geritz), Yarinacocha, no Peru (3gatti), Tauary, no Brasil, e zogue-zogue (Felix Blume), La Chorrera, na Colômbia (eltemplario8).
  - Outras matas: Panamá (3gatti), Petén (Anon6116), Rio Mindo (Chloé Despax), lagoa em Iracambi (melissapons).
  - Bichos e ações: gavião (Matt Rogalsky), lenha (martinpufin), folhas em Berlim e cascalho (Peter Cusack), folhas na Itália (Giovanni Raciti), folhas em Dorset (aporee_30121_34649), lama (Andreas Usenbenz), praia (Richard Bentley).
  - **Confirmar antes do lançamento:** a marca de domínio público foi posta por quem enviou. Vale escrever aos autores e guardar a resposta.
- **Feitos por código:** baques, assobio do golpe, botões, recompensa e parte das batidas.

### Jogo no navegador (`game3d/`)

- Pessoas, roupas e movimentos: MakeHuman (CC0) e CMU Motion Capture, os mesmos listados acima, convertidos por `game3d/tools/blender/exporta.py`.
- Reações do corpo (`src/ajian-dados.js`): **Ajian Motion** 6.5, github.com/Ajian-Motion/ajian-motion, commit f2fcfed, licença **MIT** para motor, movimentos e dados gerados. Pede manter o aviso de direitos e o texto da licença, que vão no topo do arquivo e no jogo montado. A personagem AC02 do mesmo repositório **não** foi usada: é só para uso não comercial.
- Animais: modelos do Raphael (Tripo) e tucunaré por script, também convertidos do projeto Unity.
- Capivara, cutia, paca, aranha, morcego, pirarucu (`game3d/tools/bichos/`), espada, facão, machado, lança, lascas de golpe e sons de lança, madeira e baque: feitos por script neste projeto.
- Lendas (`bicho-mapinguari.glb`, `bicho-curupira.glb`, `bicho-boitata.glb`): feitas por script neste projeto (`game3d/tools/bichos/lendas.py`). Cabeça e mãos do Curupira partem do corpo MakeHuman (CC0) do jogo, deformadas por script. Vozes e assobio criados na hora (`src/voz-lendas.js`).
- Construções (`www/assets/tex/obra_*.webp`): **Poly Haven**, CC0, weathered_brown_planks (tábua), rough_wood (tronco), thatch_roof_angled (palha) e mossy_rock (pedra), via projeto Unity; corda, topo de tora e tecido, por script (`game3d/tools/construcao/texturas.py`). Peças da casa (`obras.glb`) e ícones (`www/assets/icones`): por script neste projeto.
- Relevo e aspereza do terreno e da mata (`www/assets/tex/*_nr.webp`): **Poly Haven**, CC0, mapas de normal e de aspereza de leaves_forest_ground, forest_leaves_03, brown_mud, aerial_beach_01, mossy_rock, grass_ground, palm_tree_bark, tree_bark_03, jolcham_oak_bark_01, palm_bark, anthurium_botany_01, calathea_orbifolia_01, fern_02, potted_plant_02, pachira_aquatica_01, rock_moss_set_02, dead_tree_trunk, dead_tree_trunk_02 e boulder_01, compactados por `game3d/tools/blender/texturas_nr.py`. O de `folhagem` é calculado da nossa própria montagem de folhas.

- **Sons do jogo no navegador** (`game3d/www/assets/som/`, com a harpia): recortes das mesmas gravações listadas em `unity/tools/sons/fontes.json` (ver "Sons" acima).
