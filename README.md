# Amazon Survival 🌿

Jogo de sobrevivência e domar criaturas inspirado em ARK, ambientado na Amazônia — fauna real, megafauna pré-histórica e folclore — para PC (Steam), com visual realista.

> **O jogo atual está em `game3d/`** (Three.js, no navegador; decisão de 2026-12-27): `cd game3d && npm install && npm run dev`. O projeto Unity abaixo está parado e guardado.
>
> **Versão Unity: `unity/`** (Unity 6.3 LTS + HDRP). Passo a passo: [`docs/11-unity.md`](docs/11-unity.md). As pastas `game3d/` e `game/` são os protótipos de navegador.

## Abrir no seu PC

1. **Baixar:** no GitHub Desktop, **File > Clone repository**, escolha `raphael321/AmazonSurvival`. Se a pasta `unity` não aparecer, troque a **Current branch** para `claude/vibrant-bell-wxsx3r`.
2. **Unity:** no Unity Hub, **Projects > Add > Add project from disk**, escolha a pasta **`unity`** (a de dentro) e abra com o Unity **6000.3**. Clique em **Montar** e depois em **Play**.
3. **Claude no PC:** no app do Claude, aba **Code**, ambiente **Local**, **Open folder…**, escolha a pasta **`AmazonSurvival`** inteira. Cole o texto de [`prompts/unity-primeira-abertura.md`](prompts/unity-primeira-abertura.md).

Detalhes, controles e o que fazer se der erro: [`docs/11-unity.md`](docs/11-unity.md).

## Estrutura

```
Amazon Survival/
├── CLAUDE.md               ← instruções do projeto (lidas pelo Claude Code)
├── README.md
├── docs/
│   ├── 01-visao-do-jogo.md
│   ├── 02-pesquisa-de-mercado.md
│   ├── 03-referencias-tecnicas.md   ← técnica do Dunloc Online
│   ├── 04-bestiario.md
│   ├── 05-direcao-de-arte.md
│   ├── 06-roadmap.md
│   └── 07-decisoes.md
├── prompts/
│   ├── 01-piloto.md
│   └── 02-refinamentos.md
├── refs/                   ← imagens de referência (nunca carregadas pelo jogo)
├── game/                   ← código do jogo (vazio até o piloto)
└── .claude/
    ├── agents/             ← critico-de-arte, testador-de-jogo
    └── skills/             ← tlc-prd, tlc-spec-driven, the-jury, the-fool,
                              playwright-skill, chrome-devtools,
                              perf-web-optimization, subagent-creator
```

## Rodar o piloto 3D (Three.js)

```bash
cd game3d && npm install && npm run dev
# abra http://localhost:8090
```

## Rodar o jogo

```bash
python3 -m http.server -d game 8080
# abra http://localhost:8080
```

## Créditos

- Skills: [tech-leads-club/agent-skills](https://github.com/tech-leads-club/agent-skills) (MIT).
- Técnica de desenho por código inspirada no Dunloc Online (RafaxLab).
