using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace AmazonSurvival
{
    public enum Fase { Menu, Criando, Carregando, Jogando, Morto }

    /// <summary>O maestro: liga os sistemas, conta o tempo e cuida de começar, salvar e carregar.</summary>
    [DefaultExecutionOrder(-100)]
    public sealed class Jogo : MonoBehaviour
    {
        public static Jogo I { get; private set; }
        public Acervo acervo;
        public Camera cam;
        public Ceu ceu;
        public UnityEngine.UIElements.UIDocument documento;

        [System.NonSerialized] public Mundo mundo;
        [System.NonSerialized] public Oficina oficina;
        [System.NonSerialized] public Terreno terreno;
        [System.NonSerialized] public Vegetacao vegetacao;
        [System.NonSerialized] public Relva relva;
        [System.NonSerialized] public Obras obras;
        [System.NonSerialized] public Fauna fauna;
        [System.NonSerialized] public Jogador jogador;
        [System.NonSerialized] public Camera3 camera3;
        [System.NonSerialized] public Interface ui;
        [System.NonSerialized] public Estado estado;
        [System.NonSerialized] public Fase fase = Fase.Menu;

        public Relogio relogio => estado?.relogio;
        public Vitais vitais => estado.vitais;
        public Inventario mochila => estado.mochila;

        public sealed class Pedido { public Receita receita; public float falta; }
        public readonly List<Pedido> fila = new List<Pedido>();
        float proximoSalvo = 180, espera;

        void Awake()
        {
            I = this;
            Application.targetFrameRate = -1;
            if (!acervo) { Debug.LogError("Falta o acervo. Rode o menu Amazon Survival > Montar jogo."); enabled = false; return; }
            estado = Estado.Carrega() ?? Novo(new Aparencia());
            var ajustes = new AjustesMundo { semente = estado.semente };
            mundo = new Mundo(ajustes);
            oficina = new Oficina(ajustes);
            inicio = mundo.PontoInicial();
            if (estado.pos == Vector3.zero) Posiciona();
            T Filho<T>(string n) where T : Component { var g = new GameObject(n); g.transform.SetParent(transform, false); return g.AddComponent<T>(); }
            Filho<Som>("Som");
            terreno = Filho<Terreno>("Terreno");
            vegetacao = Filho<Vegetacao>("Vegetacao");
            relva = Filho<Relva>("Relva");
            obras = Filho<Obras>("Obras");
            fauna = Filho<Fauna>("Fauna");
            jogador = Filho<Jogador>("Jogador");
            camera3 = cam.gameObject.AddComponent<Camera3>();
        }

        void Start()
        {
            // só aqui: a raiz da interface não existe antes do OnEnable do UIDocument
            ui = gameObject.AddComponent<Interface>();
            Aplica();
            ui.MostraMenu();
        }

        public static readonly (string nome, (string enc, string id)[] pecas)[] KITS =
        {
            ("Leve", new[] { ("torso", "camiseta"), ("pernas", "calca_la"), ("pes", "tenis") }),
            ("Campo", new[] { ("torso", "camisa_social"), ("pernas", "jeans"), ("pes", "bota_couro"), ("cabeca", "chapeu") }),
            ("Trabalho", new[] { ("corpo", "macacao"), ("pes", "bota_couro") }),
            ("Expedição", new[] { ("torso", "jaqueta_campo"), ("pernas", "calca_cargo"), ("pes", "bota_cano"), ("cabeca", "chapeu_mata") }),
        };

        Estado Novo(Aparencia a, int kit = 0)
        {
            var e = new Estado { aparencia = a };
            foreach (var (enc, id) in KITS[kit].pecas) { e.encaixes.Add(enc); e.roupas.Add(id); }
            e.mochila.Poe("camucamu", 4);
            return e;
        }

        (float x, float z) inicio;
        public bool Clareira(float x, float z) => (x - inicio.x) * (x - inicio.x) + (z - inicio.z) * (z - inicio.z) < 2.4f * 2.4f;

        void Posiciona()
        {
            var (x, z) = inicio;
            estado.pos = new Vector3(x, mundo.Altura(x, z) + 0.1f, z);
            // de frente para o rio
            float melhor = float.MaxValue;
            for (int a = 0; a < 360; a += 15)
            {
                var d = Quaternion.Euler(0, a, 0) * Vector3.forward * 14;
                float h = mundo.Altura(x + d.x, z + d.z);
                if (h < melhor) { melhor = h; estado.giro = a; }
            }
        }

        /// <summary>Leva o estado para dentro da cena: aparência, roupas, casas, animais.</summary>
        void Aplica()
        {
            jogador.Aplica(estado);
            obras.Aplica(estado);
            fauna.Aplica(estado);
            camera3.yaw = estado.giro;
        }

        public void Comeca(bool novo, Aparencia a, int kit = 0)
        {
            if (novo) { estado = Novo(a, kit); Posiciona(); fila.Clear(); vegetacao.Limpa(); relva.Limpa(); Aplica(); }
            fase = Fase.Carregando;
            espera = 0;
        }

        void Update()
        {
            var foco = jogador.transform.position;
            terreno.Acompanha(foco);
            vegetacao.Acompanha(foco, fase == Fase.Carregando || fase == Fase.Menu);
            float dt = Time.deltaTime;
            switch (fase)
            {
                case Fase.Carregando:
                    espera += Time.unscaledDeltaTime;
                    ui.Progresso(terreno.Carregado(foco) * 0.6f + (vegetacao.Pronta ? 0.4f : Mathf.Min(0.35f, espera * 0.04f)));
                    if (terreno.Carregado(foco) >= 1 && (vegetacao.Pronta || espera > 20)) { jogador.PoeNoChao(); fase = Fase.Jogando; ui.MostraJogo(); }
                    break;
                case Fase.Jogando:
                    relogio.Passa(dt);
                    vitais.Passa(dt, jogador.correndo, jogador.nadando, jogador.submerso, relogio.Noite);
                    if (vitais.morto) jogador.Morre();
                    PassaFila(dt);
                    if ((proximoSalvo -= dt) < 0) Salva(true);
                    break;
            }
        }

        // ---------- fabricação ----------
        public bool Perto(string movel) => obras.Perto(movel, jogador.transform.position, 4.5f);
        public bool PodeFazer(Receita r) => mochila.Pode(r, vitais.nivel, Perto("bancada"), Perto("fogueira"));
        public void Pede(Receita r)
        {
            if (!PodeFazer(r)) { Som.Tela("ui_erro"); return; }
            if (fila.Count >= 12) { Aviso("A fila de fabricação está cheia."); return; }
            fila.Add(new Pedido { receita = r, falta = r.segundos });
        }
        void PassaFila(float dt)
        {
            if (fila.Count == 0) return;
            var p = fila[0];
            if ((p.falta -= dt) > 0) return;
            fila.RemoveAt(0);
            // o material sai no fim; se foi gasto em outra coisa, avisa em vez de criar de graça
            if (mochila.Fabrica(p.receita, vitais.nivel, true, true)) { Som.Toca("fabrica", jogador.Peito, 0.8f, 20); ui.Ganhou(p.receita.faz, p.receita.qtd); Experiencia(2 + p.receita.pede.Sum(x => x.n) * 0.15f); }
            else Aviso($"Faltou material ou espaço para {Catalogo.Itens[p.receita.faz].nome.ToLower()}.");
        }

        // ---------- avisos e recompensas ----------
        public void Aviso(string s) => ui.Aviso(s);
        public void Recebe(string id, int n)
        {
            int sobra = mochila.Poe(id, n);
            if (n - sobra > 0) ui.Ganhou(id, n - sobra);
            if (sobra > 0) { Aviso("Mochila cheia."); Som.Tela("ui_erro"); }
        }
        public void Experiencia(float q)
        {
            int antes = vitais.nivel;
            vitais.Ganha(q);
            if (vitais.nivel <= antes) return;
            Som.Tela("nivel");
            Aviso($"Nível {vitais.nivel}! Você tem {vitais.pontos} ponto(s) para gastar (Tab).");
        }

        public void Salva(bool sozinho = false)
        {
            proximoSalvo = 180;
            if (fase != Fase.Jogando) return;
            try
            {
                jogador.Guarda(estado);
                obras.Guarda(estado);
                fauna.Guarda(estado);
                estado.Grava();
                Aviso(sozinho ? "Jogo salvo automaticamente." : "Jogo salvo.");
            }
            catch (System.Exception e) { Debug.LogException(e); Aviso("Não consegui salvar: " + e.Message); }
        }

        void OnApplicationQuit() => Salva(true);
        void OnDestroy() { oficina?.Dispose(); if (I == this) I = null; }
    }
}
