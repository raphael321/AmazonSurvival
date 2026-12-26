using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.UIElements;

namespace AmazonSurvival
{
    /// <summary>Toda a interface, montada por código com UI Toolkit. O visual fica em Interface/estilo.uss.</summary>
    public sealed class Interface : MonoBehaviour
    {
        VisualElement raiz, hud, painel, tela, vinheta, preto, arrasta, listaReceitas, colunaMeio, gradeMochila, gradeFora, equipamento, atributos;
        Label dica, topo, peso, tituloMeio, alvoNome, detalhe, construir;
        VisualElement avisos, ganhos, alvo, alvoVida, alvoDoma, progresso, filaBox, mira;
        readonly Dictionary<string, (VisualElement barra, Label texto)> barras = new Dictionary<string, (VisualElement, Label)>();
        readonly List<Casa2> rapidas = new List<Casa2>(), casasMochila = new List<Casa2>(), casasFora = new List<Casa2>();
        readonly Dictionary<string, (Label l, int n, float t)> somas = new Dictionary<string, (Label, int, float)>();
        Inventario fora;
        string movel, categoria = "Tudo";
        bool aberto, pausado;
        /// <summary>Quadro em que uma janela abriu ou fechou: a mesma tecla não pode valer duas vezes.</summary>
        public int quadroJanela = -1;
        (Inventario inv, int i) pego = (null, -1);
        float tRapido, dor, tPreto;
        string assinatura = "";

        /// <summary>Tem alguma janela na frente do jogo?</summary>
        public bool Aberta => aberto || pausado || Jogo.I.fase != Fase.Jogando;

        // ---------- peças de montar ----------
        static VisualElement El(string classe, VisualElement pai = null) { var e = new VisualElement(); foreach (var c in classe.Split(' ')) e.AddToClassList(c); pai?.Add(e); return e; }
        static Label Tx(string s, string classe, VisualElement pai = null) { var l = new Label(s); foreach (var c in classe.Split(' ')) l.AddToClassList(c); pai?.Add(l); return l; }
        static Button Bt(string s, Action f, string classe, VisualElement pai = null) { var b = new Button(() => { Som.Tela("ui_clique"); f(); }) { text = s }; b.ClearClassList(); foreach (var c in ("botao " + classe).Trim().Split(' ')) b.AddToClassList(c); b.focusable = false; pai?.Add(b); return b; }
        static void Liga(VisualElement e, bool v) { if (e != null) e.style.display = v ? DisplayStyle.Flex : DisplayStyle.None; }

        /// <summary>Um quadradinho de item.</summary>
        sealed class Casa2 : VisualElement
        {
            public Inventario inv; public int i;
            readonly VisualElement icone, uso;
            readonly Label n, sigla;
            string visto = "-";
            public Casa2(Inventario inv, int i, string atalho = null)
            {
                this.inv = inv; this.i = i;
                AddToClassList("casa");
                icone = El("casa-icone", this); sigla = Tx("", "casa-sigla", this); n = Tx("", "casa-n", this); uso = El("casa-uso", this);
                if (atalho != null) Tx(atalho, "casa-atalho", this);
                foreach (var c in Children()) c.pickingMode = PickingMode.Ignore;
            }
            public void Mostra(bool escolhida)
            {
                var p = inv.casas[i];
                bool v = Inventario.Vazia(p);
                string a = v ? "" : p.id + p.n + ":" + (int)p.uso;
                EnableInClassList("casa-escolhida", escolhida);
                if (a == visto) return;
                visto = a;
                Pinta(icone, sigla, v ? null : p.id);
                n.text = v || p.n < 2 ? "" : p.n.ToString();
                bool gasta = !v && p.Item.durabilidade > 0 && p.Item.tipo != Tipo.Roupa;
                Liga(uso, gasta);
                if (gasta) uso.style.width = Length.Percent(Mathf.Clamp01(1 - p.uso / p.Item.durabilidade) * 86);
            }
        }
        static void Pinta(VisualElement icone, Label sigla, string id)
        {
            var t = id == null ? null : Jogo.I.acervo.Icone(id);
            icone.style.backgroundImage = t ? new StyleBackground(t) : new StyleBackground(StyleKeyword.None);
            sigla.text = id == null || t ? "" : Catalogo.Itens[id].nome.Substring(0, Mathf.Min(5, Catalogo.Itens[id].nome.Length));
        }

        // ---------- montagem ----------
        void Awake()
        {
            raiz = Jogo.I.documento.rootVisualElement;
            raiz.Clear();
            raiz.AddToClassList("raiz");
            vinheta = El("vinheta", raiz); vinheta.pickingMode = PickingMode.Ignore;
            MontaHud();
            MontaPainel();
            tela = El("tela", raiz);
            arrasta = El("arrasta", raiz); arrasta.pickingMode = PickingMode.Ignore; Liga(arrasta, false);
            preto = El("preto", raiz); preto.pickingMode = PickingMode.Ignore; preto.style.opacity = 0;
            raiz.RegisterCallback<PointerMoveEvent>(e => { arrasta.style.left = e.position.x - 26; arrasta.style.top = e.position.y - 26; });
            raiz.RegisterCallback<PointerUpEvent>(Solta);
        }

        void MontaHud()
        {
            hud = El("hud", raiz); hud.pickingMode = PickingMode.Ignore;
            topo = Tx("", "topo", hud);
            var b = El("barras", hud);
            foreach (var (id, nome) in new[] { ("vida", "Vida"), ("energia", "Energia"), ("fome", "Fome"), ("sede", "Sede"), ("folego", "Fôlego") })
            {
                var l = El("barra-linha", b);
                Tx(nome, "barra-nome", l);
                var f = El("barra-fundo", l);
                barras[id] = (El("barra " + id, f), Tx("", "barra-valor", l));
            }
            var xp = El("barra-linha", b);
            Tx("Nível", "barra-nome", xp);
            barras["xp"] = (El("barra xp", El("barra-fundo", xp)), Tx("", "barra-valor", xp));
            var r = El("rapida", hud);
            for (int i = 0; i < 8; i++) { var c = new Casa2(Jogo.I.mochila, i, (i + 1).ToString()); r.Add(c); rapidas.Add(c); }
            mira = El("mira", hud);
            dica = Tx("", "dica", hud);
            construir = Tx("", "construir", hud);
            avisos = El("avisos", hud);
            ganhos = El("ganhos", hud);
            alvo = El("alvo", hud);
            alvoNome = Tx("", "alvo-nome", alvo);
            alvoVida = El("barra vida", El("barra-fundo", alvo));
            alvoDoma = El("barra doma", El("barra-fundo", alvo));
            Ignora(hud);
        }
        static void Ignora(VisualElement e) { e.pickingMode = PickingMode.Ignore; foreach (var f in e.Children()) Ignora(f); }

        void MontaPainel()
        {
            painel = El("painel", raiz);
            var c1 = El("coluna", painel);
            Tx("Mochila", "titulo", c1);
            gradeMochila = El("grade", c1);
            peso = Tx("", "nota", c1);
            detalhe = Tx("Passe o mouse num item. Arraste para mover, botão direito para usar ou vestir, Shift + clique para passar ao baú.", "detalhe", c1);
            colunaMeio = El("coluna estreita", painel);
            tituloMeio = Tx("Sobrevivente", "titulo", colunaMeio);
            gradeFora = El("grade", colunaMeio);
            equipamento = El("equipamento", colunaMeio);
            atributos = El("atributos", colunaMeio);
            var c3 = El("coluna", painel);
            Tx("Fabricar", "titulo", c3);
            var abas = El("abas", c3);
            foreach (var a in new[] { "Tudo", "Ferramentas", "Roupas", "Casa", "Comida" })
            {
                Button bt = null;
                bt = Bt(a, () => { categoria = a; assinatura = ""; foreach (var x in abas.Children()) x.RemoveFromClassList("aba-ativa"); bt.AddToClassList("aba-ativa"); }, a == "Tudo" ? "aba aba-ativa" : "aba", abas);
            }
            var s = new ScrollView(ScrollViewMode.Vertical) { horizontalScrollerVisibility = ScrollerVisibility.Hidden };
            s.AddToClassList("receitas");
            s.mouseWheelScrollSize = 30;
            c3.Add(s);
            listaReceitas = s;
            filaBox = El("fila", c3);
            progresso = El("barra xp", El("barra-fundo", filaBox));
            Tx("", "nota", filaBox);
            Liga(painel, false);
        }

        void Grade(VisualElement g, List<Casa2> l, Inventario inv)
        {
            if (l.Count > 0 && l[0].inv == inv && l.Count == inv.casas.Length) return;
            g.Clear();
            l.Clear();
            for (int i = 0; i < inv.casas.Length; i++)
            {
                var c = new Casa2(inv, i, g == gradeMochila && i < 8 ? (i + 1).ToString() : null);
                c.RegisterCallback<PointerDownEvent>(e => Pega(c, e));
                c.RegisterCallback<PointerEnterEvent>(e => { if (!Inventario.Vazia(c.inv.casas[c.i])) detalhe.text = Descreve(c.inv.casas[c.i].Item); });
                g.Add(c);
                l.Add(c);
            }
        }

        static string Descreve(Item i)
        {
            var s = i.nome + "\n" + i.sobre;
            if (i.tipo == Tipo.Comida) s += $"\nFome {i.fome:+0;-0;0} · Sede {i.sede:+0;-0;0}" + (i.vida != 0 ? $" · Vida {i.vida:+0;-0}" : "");
            if (i.dano > 0) s += $"\nDano {i.dano:0}" + (i.danoMadeira > 1 ? $" · Madeira {i.danoMadeira:0}x" : "") + (i.danoPedra > 1 ? $" · Pedra {i.danoPedra:0}x" : "");
            if (i.armadura > 0) s += $"\nProteção {i.armadura:0}";
            return s + $"\nPeso {i.peso:0.##} kg";
        }

        // ---------- arrastar, usar, passar ----------
        void Pega(Casa2 c, PointerDownEvent e)
        {
            var p = c.inv.casas[c.i];
            if (Inventario.Vazia(p)) return;
            if (e.button == 1) { Usa(c); return; }
            if (e.button != 0) return;
            if (e.shiftKey && fora != null) { Passa(c); return; }
            pego = (c.inv, c.i);
            arrasta.Clear();
            var ic = El("casa-icone", arrasta); var sg = Tx("", "casa-sigla", arrasta);
            Pinta(ic, sg, p.id);
            arrasta.style.left = e.position.x - 26; arrasta.style.top = e.position.y - 26;
            Liga(arrasta, true);
        }
        void Solta(PointerUpEvent e)
        {
            if (pego.inv == null) return;
            Liga(arrasta, false);
            var al = raiz.panel.Pick(e.position);
            while (al != null && !(al is Casa2)) al = al.parent;
            if (al is Casa2 d) pego.inv.Troca(pego.i, d.inv, d.i);
            pego = (null, -1);
        }
        void Usa(Casa2 c)
        {
            var p = c.inv.casas[c.i];
            if (c.inv != Jogo.I.mochila) { Passa(c); return; }
            if (p.Item.tipo == Tipo.Comida) Jogo.I.jogador.Come(c.i);
            else if (p.Item.tipo == Tipo.Roupa) { Jogo.I.jogador.Veste(c.i); Sobrevivente(); }
            else if (c.i >= 8) { int l = Array.FindIndex(Jogo.I.mochila.casas, 0, 8, Inventario.Vazia); if (l >= 0) Jogo.I.mochila.Troca(c.i, Jogo.I.mochila, l); }
        }
        void Passa(Casa2 c)
        {
            var para = c.inv == Jogo.I.mochila ? fora : Jogo.I.mochila;
            if (para == null) return;
            var p = c.inv.casas[c.i];
            int sobra = para.Poe(p.id, p.n, p.uso);
            if (sobra > 0) p.n = sobra; else c.inv.casas[c.i] = null;
            c.inv.mudou?.Invoke();
        }

        // ---------- coluna do meio ----------
        void Sobrevivente()
        {
            Liga(gradeFora, fora != null); Liga(equipamento, fora == null); Liga(atributos, fora == null);
            if (fora != null) return;
            equipamento.Clear();
            var v = Jogo.I.jogador.corpo.vestido;
            foreach (var (enc, nome) in new[] { ("cabeca", "Cabeça"), ("torso", "Tronco"), ("pernas", "Pernas"), ("corpo", "Corpo inteiro"), ("maos", "Mãos"), ("pes", "Pés") })
            {
                var l = El("vestido", equipamento);
                v.TryGetValue(enc, out var id);
                var q = El("casa", l); var ic = El("casa-icone", q); var sg = Tx("", "casa-sigla", q);
                Pinta(ic, sg, string.IsNullOrEmpty(id) ? null : id);
                var t = El("vestido-texto", l);
                Tx(nome, "nota", t);
                Tx(string.IsNullOrEmpty(id) ? "vazio" : Catalogo.Itens[id].nome, "vestido-nome", t);
                if (!string.IsNullOrEmpty(id)) { string e = enc; Bt("Tirar", () => { Jogo.I.jogador.Despe(e); Sobrevivente(); }, "mini", l); }
            }
            atributos.Clear();
            var vt = Jogo.I.vitais;
            Tx($"Proteção {Jogo.I.jogador.corpo.Armadura:0}   ·   Pontos livres: {vt.pontos}", "nota", atributos);
            foreach (var (id, texto) in new[] { ("vida", $"Vida máxima {vt.vidaMax:0}"), ("energia", $"Energia máxima {vt.energiaMax:0}"), ("forca", $"Força {vt.forca * 100:0}%") })
            {
                var l = El("atributo", atributos);
                Tx(texto, "vestido-nome", l);
                if (vt.pontos > 0) Bt("+", () => { vt.Melhora(id); Sobrevivente(); }, "mini", l);
            }
        }

        // ---------- receitas ----------
        static string Classe(string id) { var t = Catalogo.Itens[id].tipo; return t == Tipo.Roupa ? "Roupas" : t == Tipo.Construcao || t == Tipo.Movel ? "Casa" : t == Tipo.Comida ? "Comida" : "Ferramentas"; }

        void Receitas()
        {
            var j = Jogo.I;
            bool bancada = j.Perto("bancada"), fogo = j.Perto("fogueira");
            // só refaz a lista quando algo que ela mostra mudou
            var a = categoria + bancada + fogo + j.vitais.nivel + "|" + string.Join(",", j.mochila.casas.Where(c => !Inventario.Vazia(c)).Select(c => c.id + c.n));
            var rato = Mouse.current;
            if (a == assinatura || rato != null && (rato.leftButton.isPressed || rato.leftButton.wasReleasedThisFrame)) return; // não troca o botão no meio do clique
            assinatura = a;
            listaReceitas.Clear();
            var l = Catalogo.Receitas.Where(r => categoria == "Tudo" || Classe(r.faz) == categoria)
                .OrderBy(r => movel == "fogueira" ? r.onde != "fogueira" : movel == "bancada" && r.onde != "bancada").ThenBy(r => !j.PodeFazer(r)).ThenBy(r => r.nivel);
            foreach (var r in l)
            {
                var it = Catalogo.Itens[r.faz];
                bool nivel = j.vitais.nivel >= r.nivel, lugar = r.onde == "maos" || (r.onde == "bancada" ? bancada : fogo), pode = j.PodeFazer(r);
                var linha = El(pode ? "receita" : "receita apagada", listaReceitas);
                var ic = El("casa-icone receita-icone", linha); var sg = Tx("", "casa-sigla", linha);
                Pinta(ic, sg, r.faz);
                if (string.IsNullOrEmpty(sg.text)) sg.RemoveFromHierarchy();
                var t = El("receita-texto", linha);
                Tx(it.nome + (r.qtd > 1 ? $" x{r.qtd}" : ""), "receita-nome", t);
                var ing = El("ingredientes", t);
                foreach (var (id, n) in r.pede) { int tem = j.mochila.Conta(id); Tx($"{Catalogo.Itens[id].nome} {tem}/{n}", tem >= n ? "tem" : "falta", ing); }
                if (!nivel) Tx($"Nível {r.nivel}", "falta", linha);
                else if (!lugar) Tx(r.onde == "bancada" ? "Na bancada" : "Na fogueira", "falta", linha);
                else { var rr = r; var b = Bt("Fazer", () => { j.Pede(rr); }, "mini", linha); b.SetEnabled(pode); }
                linha.RegisterCallback<PointerEnterEvent>(e => detalhe.text = Descreve(it));
            }
        }

        // ---------- janelas ----------
        public void Abre(Inventario inv = null, string titulo = null, string qual = null)
        {
            if (!aberto) Som.Tela("ui_abre");
            fora = inv;
            movel = qual;
            aberto = true;
            quadroJanela = Time.frameCount;
            assinatura = "";
            tituloMeio.text = titulo ?? "Sobrevivente";
            Grade(gradeMochila, casasMochila, Jogo.I.mochila);
            if (fora != null) Grade(gradeFora, casasFora, fora);
            Sobrevivente();
            Liga(painel, true);
        }
        public void Fecha() { if (aberto) { quadroJanela = Time.frameCount; Som.Tela("ui_abre", 0.7f); } aberto = false; fora = null; movel = null; pego = (null, -1); Liga(arrasta, false); Liga(painel, false); }

        VisualElement Tela(string classe) { tela.Clear(); tela.style.display = DisplayStyle.Flex; tela.pickingMode = PickingMode.Position; return El(classe, tela); }

        /// <summary>O escuro atrás do menu vai sumindo para a direita, sem borda. O USS não tem degradê.</summary>
        static void Degrade(MeshGenerationContext g)
        {
            float w = g.visualElement.layout.width, h = g.visualElement.layout.height;
            if (!(w > 0) || !(h > 0)) return;
            var paradas = new (float x, float alfa)[] { (0, 0.72f), (0.55f, 0.62f), (0.85f, 0.42f), (1.15f, 0.18f), (1.5f, 0) };
            int n = paradas.Length;
            var m = g.Allocate(n * 2, (n - 1) * 6);
            foreach (var (x, alfa) in paradas)
            {
                Color32 cor = new Color(6 / 255f, 10 / 255f, 7 / 255f, alfa);
                m.SetNextVertex(new Vertex { position = new Vector3(x * w, 0, Vertex.nearZ), tint = cor });
                m.SetNextVertex(new Vertex { position = new Vector3(x * w, h, Vertex.nearZ), tint = cor });
            }
            for (int i = 0; i < n - 1; i++)
            {
                int a = i * 2;
                foreach (int k in new[] { a, a + 2, a + 1, a + 1, a + 2, a + 3 }) m.SetNextIndex((ushort)k);
            }
        }

        public void MostraMenu()
        {
            Jogo.I.fase = Fase.Menu;
            Liga(hud, false); Fecha();
            var c = Tela("menu");
            c.generateVisualContent += Degrade;
            Tx("AMAZON SURVIVAL", "logo", c);
            Tx("Sobreviva, construa e dome a floresta", "sublogo", c);
            if (Estado.Existe) Bt("Continuar", () => { Carrega(); Jogo.I.Comeca(false, null); }, "grande", c);
            Bt("Novo jogo", MostraCriacao, "grande", c);
            Bt("Sair", Application.Quit, "grande", c);
            Volumes(c);
            Controles(c);
        }

        // os dois volumes, no menu e na pausa
        static void Volumes(VisualElement pai)
        {
            void Linha(string nome, Func<float> le, Action<float> poe)
            {
                var l = El("escolha", pai);
                Tx(nome, "escolha-nome", l);
                Label v = null;
                void Muda(float d) { poe(Mathf.Round((le() + d) * 10) / 10); v.text = $"{le() * 100:0}%"; }
                Bt("-", () => Muda(-0.1f), "mini", l);
                v = Tx($"{le() * 100:0}%", "escolha-valor", l);
                Bt("+", () => Muda(0.1f), "mini", l);
            }
            Linha("Volume", () => Som.Geral, x => Som.Geral = x);
            Linha("Sons da mata", () => Som.Mata, x => Som.Mata = x);
        }

        static void Controles(VisualElement pai) => Tx("WASD andar · Shift correr · Espaço pular · Alt andar devagar · E interagir · Botão esquerdo bater ou usar · Botão direito mirar com o arco · 1 a 8 barra rápida · Tab mochila e fabricação · F montar · B bolsa do animal · C mergulhar · T trocar flecha · R girar peça · X (segure) desmontar · Esc pausa", "controles", pai);

        void MostraCriacao()
        {
            var j = Jogo.I;
            j.fase = Fase.Criando;
            var a = new Aparencia();
            int kit = 0;
            void Atualiza()
            {
                var v = j.jogador.corpo.vestido;
                v.Clear();
                foreach (var (enc, id) in Jogo.KITS[kit].pecas) v[enc] = id;
                j.jogador.corpo.Monta(a);
                Desenha();
            }
            void Desenha()
            {
                var c = Tela("criacao");
                Tx("Seu sobrevivente", "titulo", c);
                void Linha(string nome, string valor, Action<int> muda)
                {
                    var l = El("escolha", c);
                    Tx(nome, "escolha-nome", l);
                    Bt("<", () => { muda(-1); Atualiza(); }, "mini", l);
                    Tx(valor, "escolha-valor", l);
                    Bt(">", () => { muda(1); Atualiza(); }, "mini", l);
                }
                int Roda(int v, int d, int n) => ((v + d) % n + n) % n;
                var cab = j.jogador.corpo.Cabelos();
                Linha("Corpo", a.corpo == "m" ? "Masculino" : "Feminino", d => { a.corpo = a.corpo == "m" ? "f" : "m"; a.barba = false; });
                Linha("Pele", $"Tom {a.pele + 1}", d => a.pele = Roda(a.pele, d, 3));
                Linha("Cabelo", a.cabelo == "" ? "Raspado" : a.cabelo.Replace("cabelo_", "").Replace("tranca", "trança"), d => { var l = cab.Append("").ToArray(); a.cabelo = l[Roda(Array.IndexOf(l, a.cabelo), d, l.Length)]; });
                Linha("Cor do cabelo", new[] { "Castanho", "Preto", "Mel", "Loiro", "Ruivo", "Grisalho" }[a.corCabelo], d => a.corCabelo = Roda(a.corCabelo, d, Personagem.CABELOS.Length));
                if (a.corpo == "m") Linha("Barba", a.barba ? "Com barba" : "Sem barba", d => a.barba = !a.barba);
                Linha("Roupa", Jogo.KITS[kit].nome, d => kit = Roda(kit, d, Jogo.KITS.Length));
                Tx("Segure o botão direito e arraste para girar.", "nota", c);
                var fim = El("escolha", c);
                Bt("Voltar", () => { j.jogador.Aplica(j.estado); MostraMenu(); }, "", fim); // desfaz a prova de roupa
                Bt("Começar", () => { Carrega(); j.Comeca(true, a, kit); }, "ouro", fim);
                if (Estado.Existe) Tx("Começar um novo jogo substitui o jogo salvo no próximo salvamento.", "falta", c);
            }
            Atualiza();
        }

        VisualElement barraCarga;
        void Carrega()
        {
            var c = Tela("carregando");
            Tx("Entrando na floresta", "logo", c);
            barraCarga = El("barra xp", El("barra-fundo larga", c));
            Tx(new[] { "O machado de pedra é o primeiro passo: madeira, pedra e fibra.", "À noite a onça enxerga mais longe que você. Fogo espanta.", "Palafita não alaga: construa perto do rio sem medo.", "O amazonssauro é manso. Buriti na mão conquista." }[UnityEngine.Random.Range(0, 4)], "sublogo", c);
        }
        public void Progresso(float f) { if (barraCarga != null) barraCarga.style.width = Length.Percent(Mathf.Clamp01(f) * 100); }

        public void MostraJogo()
        {
            Time.timeScale = 1;
            pausado = false;
            tela.Clear();
            Liga(tela, false);
            Liga(hud, true);
            foreach (var r in rapidas) r.inv = Jogo.I.mochila;
            avisos.Clear();
            dor = 0;
            Escurece();
            if (Jogo.I.relogio.dia == 1 && Jogo.I.vitais.nivel == 1) Aviso("Colha capim e pedras com E. Depois, Tab para fabricar o machado de pedra.");
        }

        public void MostraMorte()
        {
            Fecha();
            Liga(hud, false);
            var c = Tela("morte");
            Tx("Você não resistiu", "logo", c);
            Tx("Suas coisas ficaram no lugar onde caiu.", "sublogo", c);
            Bt("Renascer", () => { Carrega(); Jogo.I.jogador.Renasce(); }, "grande ouro", c);
        }

        void Pausa(bool v)
        {
            pausado = v;
            Time.timeScale = v ? 0 : 1;
            if (!v) { tela.Clear(); Liga(tela, false); return; }
            var c = Tela("menu");
            c.generateVisualContent += Degrade;
            Tx("Pausa", "logo", c);
            Bt("Continuar", () => Pausa(false), "grande", c);
            Bt("Salvar", () => { Jogo.I.Salva(); Pausa(false); }, "grande", c);
            Bt("Salvar e sair", () => { Jogo.I.Salva(); Application.Quit(); }, "grande", c);
            Volumes(c);
            Controles(c);
        }

        public void Escurece() { tPreto = 1.6f; }
        public void Dor(float d) => dor = Mathf.Min(1, dor + 0.25f + d * 0.02f);

        // ---------- avisos ----------
        public void Aviso(string s)
        {
            if (avisos.childCount > 0 && avisos[avisos.childCount - 1] is Label u && u.text == s) return;
            var l = Tx(s, "aviso", avisos);
            l.pickingMode = PickingMode.Ignore;
            while (avisos.childCount > 5) avisos.RemoveAt(0);
            l.schedule.Execute(() => l.AddToClassList("sumindo")).StartingIn(4200);
            l.schedule.Execute(() => l.RemoveFromHierarchy()).StartingIn(5000);
        }
        public void Ganhou(string id, int n)
        {
            // junta ganhos iguais seguidos: "+12 Madeira" em vez de doze linhas
            if (somas.TryGetValue(id, out var s) && Time.unscaledTime - s.t < 2.5f && s.l.parent != null) s = (s.l, s.n + n, Time.unscaledTime);
            else s = (Tx("", "ganho", ganhos), n, Time.unscaledTime);
            s.l.pickingMode = PickingMode.Ignore;
            s.l.text = $"+{s.n} {Catalogo.Itens[id].nome}";
            somas[id] = s;
            while (ganhos.childCount > 7) ganhos.RemoveAt(0);
        }

        public void Barra() { for (int i = 0; i < rapidas.Count; i++) rapidas[i].Mostra(i == Jogo.I.jogador.casa); }

        // ---------- quadro a quadro ----------
        void Update()
        {
            var j = Jogo.I;
            var t = Keyboard.current;
            bool jogando = j.fase == Fase.Jogando;
            if (jogando && t != null)
            {
                if (t.escapeKey.wasPressedThisFrame) { if (aberto) Fecha(); else Pausa(!pausado); }
                else if (!pausado && (t.tabKey.wasPressedThisFrame || t.iKey.wasPressedThisFrame)) { if (aberto) Fecha(); else Abre(); }
                else if (aberto && movel != null && quadroJanela != Time.frameCount && (t.eKey.wasPressedThisFrame || movel == "bolsa" && t.bKey.wasPressedThisFrame)) Fecha();
            }
            bool solto = Aberta;
            UnityEngine.Cursor.lockState = solto ? CursorLockMode.None : CursorLockMode.Locked;
            UnityEngine.Cursor.visible = solto;
            dor = Mathf.MoveTowards(dor, jogando && j.vitais.vida < j.vitais.vidaMax * 0.25f ? 0.35f : 0, Time.unscaledDeltaTime * 0.8f);
            vinheta.style.opacity = dor;
            tPreto = Mathf.Max(0, tPreto - Time.unscaledDeltaTime);
            preto.style.opacity = Mathf.Clamp01(tPreto);
            if (!jogando) return;
            Quadro(j);
        }

        void Quadro(Jogo j)
        {
            dica.text = aberto ? "" : j.jogador.dica ?? "";
            Liga(mira, !aberto);
            construir.text = !aberto && j.obras.Construindo ? (j.obras.motivo ?? "Botão esquerdo coloca") + "\nR gira · segure X para desmontar" : "";
            foreach (var par in somas.ToArray()) if (Time.unscaledTime - par.Value.t > 3) { par.Value.l.RemoveFromHierarchy(); somas.Remove(par.Key); }
            var c = j.jogador.naMira ? j.jogador.naMira : j.jogador.montaria;
            Liga(alvo, c && !c.morto && !aberto);
            if (c && !c.morto)
            {
                alvoNome.text = c.Titulo + (c.doma.domado ? " (sua)" : c.doma.dormindo ? " (dormindo)" : "");
                alvoVida.style.width = Length.Percent(c.vida / c.especie.vida * 100);
                Liga(alvoDoma.parent, !c.doma.domado && (c.doma.progresso > 0 || c.doma.torpor > 0));
                alvoDoma.style.width = Length.Percent((c.doma.dormindo || c.doma.progresso > 0 ? c.doma.progresso : c.doma.torpor / c.especie.torporMax) * 100);
            }
            if ((tRapido -= Time.unscaledDeltaTime) > 0) return;
            tRapido = 0.1f;
            var v = j.vitais;
            void B(string id, float a, float m, string s = null) { var b = barras[id]; b.barra.style.width = Length.Percent(Mathf.Clamp01(a / m) * 100); b.texto.text = s ?? Mathf.CeilToInt(a).ToString(); b.barra.EnableInClassList("critica", id != "xp" && a / m < 0.2f); }
            B("vida", v.vida, v.vidaMax); B("energia", v.energia, v.energiaMax); B("fome", v.fome, 100); B("sede", v.sede, 100); B("folego", v.folego, 100);
            Liga(barras["folego"].barra.parent.parent, v.folego < 99.5f);
            B("xp", v.xp, Vitais.XpPara(v.nivel), v.nivel.ToString());
            Barra();
            int h = (int)j.relogio.hora, min = (int)((j.relogio.hora - h) * 60);
            var p = j.jogador.transform.position;
            topo.text = $"Dia {j.relogio.dia} · {h:00}:{min / 10 * 10:00} · {Lugar(j.mundo.AmbienteEm(p.x, p.z))} · {Rosa(j.camera3.yaw)}";
            if (!aberto) return;
            foreach (var x in casasMochila) x.Mostra(x.i == j.jogador.casa);
            if (fora != null) foreach (var x in casasFora) x.Mostra(false);
            peso.text = $"Peso {j.mochila.Peso:0.0} / {j.mochila.pesoMax:0} kg" + (j.mochila.Peso > j.mochila.pesoMax ? " (pesado demais: você anda devagar)" : "");
            Receitas();
            Liga(filaBox, j.fila.Count > 0);
            if (j.fila.Count > 0)
            {
                var q = j.fila[0];
                progresso.style.width = Length.Percent((1 - q.falta / q.receita.segundos) * 100);
                ((Label)filaBox[1]).text = $"Fazendo {Catalogo.Itens[q.receita.faz].nome.ToLower()}" + (j.fila.Count > 1 ? $" (mais {j.fila.Count - 1} na fila)" : "");
            }
        }

        static string Lugar(Ambiente a)
        {
            switch (a)
            {
                case Ambiente.Rio: return "Rio"; case Ambiente.Igarape: return "Igarapé"; case Ambiente.Lago: return "Lago"; case Ambiente.Praia: return "Praia de rio";
                case Ambiente.Igapo: return "Igapó"; case Ambiente.Varzea: return "Várzea"; case Ambiente.Buritizal: return "Buritizal"; case Ambiente.Clareira: return "Clareira"; case Ambiente.Serra: return "Serra";
                default: return "Terra firme";
            }
        }
        static string Rosa(float g) => new[] { "Norte", "Nordeste", "Leste", "Sudeste", "Sul", "Sudoeste", "Oeste", "Noroeste" }[Mathf.RoundToInt(Mathf.Repeat(g, 360) / 45) % 8];
    }
}
