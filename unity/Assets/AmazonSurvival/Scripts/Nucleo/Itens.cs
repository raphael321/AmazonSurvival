using System;
using System.Collections.Generic;
using System.Linq;

namespace AmazonSurvival
{
    public enum Tipo { Material, Comida, Ferramenta, Arma, Municao, Roupa, Construcao, Movel }

    public sealed class Item
    {
        public string id, nome, sobre;
        public Tipo tipo;
        public int pilha = 100;
        public float peso = 0.1f;
        // comida
        public float fome, sede, vida;
        // ferramenta e arma
        public float dano, danoMadeira, danoPedra, alcance = 2.2f, durabilidade;
        public string animacao = "espada", modelo;
        public float torpor;
        // roupa: encaixe (torso, pernas, pes, cabeca, maos, corpo) e proteção
        public string encaixe;
        public float armadura;
        public string cor = "#ffffff";
    }

    public sealed class Receita
    {
        public string faz;
        public int qtd = 1, nivel = 1;
        public string onde = "maos"; // maos, bancada, fogueira
        public float segundos = 1.5f;
        public (string id, int n)[] pede;
    }

    /// <summary>Catálogo de tudo o que existe no jogo. Para criar um item novo, acrescente uma linha aqui.</summary>
    public static class Catalogo
    {
        public static readonly Dictionary<string, Item> Itens = new Dictionary<string, Item>();
        public static readonly List<Receita> Receitas = new List<Receita>();

        static Item Add(string id, string nome, Tipo t, string sobre, Action<Item> f = null)
        {
            var i = new Item { id = id, nome = nome, tipo = t, sobre = sobre, modelo = id };
            if (t == Tipo.Ferramenta || t == Tipo.Arma || t == Tipo.Roupa) i.pilha = 1;
            if (t == Tipo.Construcao || t == Tipo.Movel) { i.pilha = 50; i.peso = 2; }
            f?.Invoke(i);
            Itens.Add(id, i);
            return i;
        }
        static void Rec(string faz, int qtd, int nivel, string onde, float seg, params object[] pede)
        {
            var r = new Receita { faz = faz, qtd = qtd, nivel = nivel, onde = onde, segundos = seg, pede = new (string, int)[pede.Length / 2] };
            for (int i = 0; i < r.pede.Length; i++) r.pede[i] = ((string)pede[i * 2], (int)pede[i * 2 + 1]);
            Receitas.Add(r);
        }

        static Catalogo()
        {
            // ---------- materiais ----------
            Add("madeira", "Madeira", Tipo.Material, "Das árvores. O machado rende muito mais que as mãos.", i => i.peso = 0.5f);
            Add("fibra", "Fibra", Tipo.Material, "De folhas e capins. Vira corda e pano.", i => i.peso = 0.02f);
            Add("palha", "Palha", Tipo.Material, "Folhas de palmeira para o telhado.", i => i.peso = 0.05f);
            Add("pedra", "Pedra", Tipo.Material, "Solta no chão ou quebrada com a picareta.", i => i.peso = 0.5f);
            Add("minerio", "Minério de ferro", Tipo.Material, "Aparece nas pedras quebradas com picareta.", i => i.peso = 1);
            Add("ferro", "Ferro", Tipo.Material, "Minério fundido na fogueira com carvão.", i => i.peso = 1);
            Add("carvao", "Carvão", Tipo.Material, "Madeira queimada na fogueira.");
            Add("couro", "Couro", Tipo.Material, "Dos animais abatidos.", i => i.peso = 0.2f);
            Add("corda", "Corda", Tipo.Material, "Fibra trançada.", i => i.peso = 0.1f);
            Add("tecido", "Tecido", Tipo.Material, "Fibra batida e tecida.", i => i.peso = 0.1f);
            Add("tranquilizante", "Extrato de timbó", Tipo.Material, "Cipó usado há séculos para atordoar peixes. Deixa o animal sonolento.");
            // ---------- comida ----------
            Add("camucamu", "Camu-camu", Tipo.Comida, "Fruta azeda da beira do rio, cheia de vitamina C.", i => { i.fome = 5; i.sede = 6; });
            Add("acai", "Açaí", Tipo.Comida, "Dos cachos do açaizeiro.", i => { i.fome = 9; i.sede = 3; });
            Add("buriti", "Buriti", Tipo.Comida, "Fruto do buritizeiro. As antas adoram.", i => { i.fome = 8; i.sede = 2; });
            Add("castanha", "Castanha-do-pará", Tipo.Comida, "Cai em ouriços ao pé da castanheira.", i => { i.fome = 12; i.sede = -2; });
            Add("carne_crua", "Carne crua", Tipo.Comida, "Melhor assar antes de comer.", i => { i.fome = 8; i.vida = -6; i.peso = 0.4f; });
            Add("carne_assada", "Carne assada", Tipo.Comida, "Sustenta bem.", i => { i.fome = 30; i.sede = -4; i.vida = 8; i.peso = 0.3f; });
            Add("peixe_cru", "Peixe cru", Tipo.Comida, "Fresco do rio. Asse na fogueira.", i => { i.fome = 7; i.vida = -3; i.peso = 0.4f; });
            Add("peixe_assado", "Peixe na brasa", Tipo.Comida, "Peixe assado devagar.", i => { i.fome = 26; i.vida = 10; i.peso = 0.3f; });
            Add("pacoca", "Paçoca de castanha", Tipo.Comida, "Castanha pilada com açaí. Leve e forte para viagem.", i => { i.fome = 34; i.vida = 4; });
            Add("caldo", "Caldo de peixe", Tipo.Comida, "Mata a fome e a sede.", i => { i.fome = 38; i.sede = 25; i.vida = 18; });
            // ---------- ferramentas e armas ----------
            Add("machado_pedra", "Machado de pedra", Tipo.Ferramenta, "Derruba árvores.", i => { i.dano = 12; i.danoMadeira = 3; i.danoPedra = 0.5f; i.durabilidade = 80; i.animacao = "machado"; i.peso = 2; });
            Add("machado", "Machado de ferro", Tipo.Ferramenta, "Derruba árvores muito mais rápido.", i => { i.dano = 20; i.danoMadeira = 6; i.danoPedra = 0.5f; i.durabilidade = 240; i.animacao = "machado"; i.peso = 2; });
            Add("picareta", "Picareta", Tipo.Ferramenta, "Quebra pedras e solta minério.", i => { i.dano = 14; i.danoMadeira = 0.7f; i.danoPedra = 4; i.durabilidade = 160; i.animacao = "machado"; i.peso = 2.5f; });
            Add("facao", "Facão", Tipo.Arma, "Abre caminho na mata e colhe fibra em dobro.", i => { i.dano = 24; i.danoMadeira = 1; i.durabilidade = 200; i.peso = 1; });
            Add("lanca", "Lança", Tipo.Arma, "Longo alcance. Boa contra a onça.", i => { i.dano = 22; i.alcance = 3.2f; i.durabilidade = 90; i.peso = 1.5f; });
            Add("arco", "Arco", Tipo.Arma, "Precisa de flechas.", i => { i.dano = 34; i.alcance = 80; i.durabilidade = 140; i.animacao = "arco"; i.peso = 1; });
            Add("flecha", "Flecha", Tipo.Municao, "Para o arco.", i => i.peso = 0.05f);
            Add("flecha_timbo", "Flecha com timbó", Tipo.Municao, "Derruba o animal de sono para domar.", i => { i.peso = 0.05f; i.torpor = 45; i.modelo = "flecha"; });
            Add("tocha", "Tocha", Tipo.Ferramenta, "Ilumina a noite.", i => { i.dano = 8; i.danoMadeira = 0.2f; i.durabilidade = 300; });
            Add("cantil", "Cantil de madeira", Tipo.Ferramenta, "Encha no rio e beba na trilha.", i => { i.durabilidade = 5; i.animacao = "beber"; });
            // ---------- roupas (peças do personagem) ----------
            void Roupa(string id, string nome, string enc, float arm, string cor, string sobre) => Add(id, nome, Tipo.Roupa, sobre, i => { i.encaixe = enc; i.armadura = arm; i.cor = cor; i.peso = 0.6f; i.durabilidade = 100; });
            Roupa("camiseta", "Camiseta", "torso", 1, "#7d8c5c", "Algodão leve.");
            Roupa("blusa_trico", "Blusa de tricô", "torso", 3, "#a4553f", "Esquenta nas noites de friagem.");
            Roupa("camisa_social", "Camisa de manga comprida", "torso", 2, "#ffffff", "Protege do sol e dos mosquitos.");
            Roupa("jaqueta_campo", "Jaqueta de campo", "torso", 6, "#ffffff", "Resistente, com bolsos.");
            Roupa("jeans", "Calça jeans", "pernas", 3, "#ffffff", "Aguenta espinho.");
            Roupa("calca_cargo", "Calça cargo", "pernas", 4, "#ffffff", "Reforçada para a trilha.");
            Roupa("calca_la", "Calça de lona", "pernas", 2, "#8a7a5a", "Simples e confortável.");
            Roupa("macacao", "Macacão", "corpo", 6, "#ffffff", "Veste o corpo todo.");
            Roupa("bota_couro", "Bota de couro", "pes", 3, "#ffffff", "Cano curto.");
            Roupa("bota_cano", "Bota de cano alto", "pes", 5, "#ffffff", "Protege de picada de cobra.");
            Roupa("tenis", "Tênis", "pes", 1, "#ffffff", "Leve.");
            Roupa("luva", "Luvas", "maos", 2, "#5a4532", "Couro macio.");
            Roupa("chapeu", "Chapéu de palha", "cabeca", 1, "#c8a868", "Sombra no rosto.");
            Roupa("chapeu_mata", "Chapéu de selva", "cabeca", 2, "#ffffff", "Camuflado.");
            // ---------- construção ----------
            void Obra(string id, string nome, string sobre) => Add(id, nome, Tipo.Construcao, sobre);
            Obra("fundacao", "Fundação de palafita", "Base sobre esteios. Aguenta a cheia do rio.");
            Obra("piso", "Piso", "Assoalho para o andar de cima.");
            Obra("parede", "Parede", "Tábuas em moldura de esteios.");
            Obra("parede_porta", "Parede com vão", "Encaixe para a porta.");
            Obra("parede_janela", "Parede com janela", "Deixa o vento passar.");
            Obra("porta", "Porta", "Abre e fecha.");
            Obra("telhado", "Telhado de palha", "Água caída, com beiral.");
            Obra("empena", "Empena", "Fecha a lateral do telhado.");
            Obra("escada", "Escada", "Do chão ao assoalho.");
            Obra("cerca", "Guarda-corpo", "Varanda segura.");
            void Mov(string id, string nome, string sobre) => Add(id, nome, Tipo.Movel, sobre);
            Mov("fogueira", "Fogueira", "Assa comida, funde ferro, ilumina e espanta bichos.");
            Mov("bancada", "Bancada", "Libera as receitas avançadas.");
            Mov("bau", "Baú", "Guarda 40 pilhas de itens.");
            Mov("rede", "Rede de dormir", "Passa a noite e marca onde você renasce.");

            // ---------- receitas ----------
            Rec("corda", 1, 1, "maos", 1, "fibra", 6);
            Rec("tecido", 1, 1, "maos", 1.5f, "fibra", 10);
            Rec("machado_pedra", 1, 1, "maos", 3, "madeira", 2, "pedra", 3, "fibra", 8);
            Rec("lanca", 1, 1, "maos", 3, "madeira", 4, "pedra", 1, "fibra", 6);
            Rec("tocha", 1, 1, "maos", 2, "madeira", 1, "fibra", 5, "palha", 3);
            Rec("fogueira", 1, 1, "maos", 4, "madeira", 6, "pedra", 10);
            Rec("cantil", 1, 2, "maos", 3, "madeira", 3, "corda", 1);
            Rec("bancada", 1, 2, "maos", 5, "madeira", 25, "pedra", 6, "corda", 4);
            Rec("fundacao", 1, 2, "maos", 3, "madeira", 14, "corda", 2);
            Rec("parede", 1, 2, "maos", 2, "madeira", 8, "corda", 1);
            Rec("parede_porta", 1, 2, "maos", 2, "madeira", 7, "corda", 1);
            Rec("telhado", 1, 2, "maos", 2, "madeira", 4, "palha", 18, "corda", 1);
            Rec("escada", 1, 2, "maos", 2, "madeira", 8);
            Rec("rede", 1, 2, "maos", 4, "tecido", 4, "corda", 6, "madeira", 4);
            Rec("arco", 1, 3, "maos", 4, "madeira", 6, "corda", 3);
            Rec("flecha", 5, 3, "maos", 2, "madeira", 1, "pedra", 1, "fibra", 3);
            Rec("parede_janela", 1, 3, "maos", 2, "madeira", 8, "corda", 1);
            Rec("empena", 1, 3, "maos", 2, "madeira", 5, "corda", 1);
            Rec("cerca", 1, 3, "maos", 1.5f, "madeira", 4, "corda", 1);
            Rec("porta", 1, 3, "maos", 3, "madeira", 6, "corda", 2);
            Rec("piso", 1, 3, "maos", 2, "madeira", 10, "corda", 1);
            Rec("bau", 1, 3, "maos", 4, "madeira", 16, "corda", 2);
            Rec("picareta", 1, 3, "bancada", 4, "madeira", 4, "pedra", 8, "corda", 2);
            Rec("facao", 1, 4, "bancada", 5, "madeira", 2, "ferro", 3, "couro", 1);
            Rec("machado", 1, 5, "bancada", 5, "madeira", 4, "ferro", 4, "corda", 1);
            Rec("tranquilizante", 1, 4, "bancada", 2, "fibra", 12, "camucamu", 3);
            Rec("flecha_timbo", 5, 4, "bancada", 2, "flecha", 5, "tranquilizante", 1);
            Rec("camiseta", 1, 1, "maos", 3, "tecido", 3);
            Rec("calca_la", 1, 1, "maos", 3, "tecido", 4);
            Rec("chapeu", 1, 1, "maos", 3, "palha", 12, "fibra", 4);
            Rec("tenis", 1, 2, "bancada", 3, "tecido", 2, "couro", 1);
            Rec("camisa_social", 1, 2, "bancada", 3, "tecido", 5);
            Rec("jeans", 1, 2, "bancada", 4, "tecido", 6);
            Rec("blusa_trico", 1, 3, "bancada", 4, "tecido", 7);
            Rec("luva", 1, 3, "bancada", 3, "couro", 3);
            Rec("bota_couro", 1, 3, "bancada", 4, "couro", 5, "corda", 1);
            Rec("chapeu_mata", 1, 4, "bancada", 3, "tecido", 4, "couro", 1);
            Rec("calca_cargo", 1, 4, "bancada", 4, "tecido", 8, "couro", 3);
            Rec("macacao", 1, 5, "bancada", 5, "tecido", 14, "couro", 2);
            Rec("jaqueta_campo", 1, 5, "bancada", 5, "tecido", 10, "couro", 6);
            Rec("bota_cano", 1, 5, "bancada", 5, "couro", 10, "corda", 2);
            Rec("pacoca", 1, 2, "maos", 2, "castanha", 3, "acai", 2);
            Rec("carne_assada", 1, 1, "fogueira", 8, "carne_crua", 1);
            Rec("peixe_assado", 1, 1, "fogueira", 7, "peixe_cru", 1);
            Rec("caldo", 1, 2, "fogueira", 12, "peixe_cru", 2, "castanha", 1, "camucamu", 1);
            Rec("carvao", 2, 1, "fogueira", 6, "madeira", 3);
            Rec("ferro", 1, 3, "fogueira", 12, "minerio", 2, "carvao", 1);
        }

        /// <summary>O que cada planta dá: vida, e o que cai a cada golpe ou colheita.</summary>
        public sealed class Recurso { public float vida; public string tipo; public (string id, int n)[] da; public (string id, int n)[] colhe; public float raio; public string nome; }
        static Recurso Arv(string nome, float vida, int madeira, float raio, string fruto = null, int palha = 0) => new Recurso
        {
            nome = nome, vida = vida, tipo = "madeira", raio = raio,
            da = palha > 0 ? new[] { ("madeira", madeira), ("palha", palha), ("fibra", palha / 2) } : new[] { ("madeira", madeira), ("fibra", madeira / 2 + 1) },
            colhe = fruto == null ? null : new[] { (fruto, 3) },
        };
        static Recurso Mato(string nome, params (string, int)[] c) => new Recurso { nome = nome, vida = 1, tipo = "mato", colhe = c, da = c };
        public static readonly Dictionary<string, Recurso> Recursos = new Dictionary<string, Recurso>
        {
            ["sumauma"] = Arv("Samaúma", 60, 60, 2f), ["castanheira"] = Arv("Castanheira", 42, 40, 0.7f, "castanha"), ["angelim"] = Arv("Angelim", 27, 28, 0.55f), ["matamata"] = Arv("Matamatá", 22, 24, 0.5f),
            ["ipe"] = Arv("Ipê-amarelo", 27, 28, 0.45f), ["igapo"] = Arv("Árvore do igapó", 18, 20, 0.6f), ["acai"] = Arv("Açaizeiro", 8, 6, 0.45f, "acai", 10), ["buriti"] = Arv("Buriti", 12, 10, 0.35f, "buriti", 16),
            ["paxiuba"] = Arv("Paxiúba", 8, 8, 0.45f, null, 6), ["embauba"] = Arv("Embaúba", 6, 6, 0.25f), ["arvoreta"] = Arv("Árvore jovem", 4, 4, 0.17f), ["arvoreta2"] = Arv("Árvore jovem", 4, 4, 0.17f),
            ["pedra_a"] = Pedra(10), ["pedra_b"] = Pedra(10), ["pedra_c"] = Pedra(10), ["matacao"] = Pedra(26),
            ["tronco_a"] = Arv("Tronco caído", 8, 14, 0.4f), ["tronco_b"] = Arv("Tronco caído", 8, 14, 0.4f),
            ["camu"] = Mato("Camu-camu", ("camucamu", 4)), ["muda"] = Mato("Muda", ("fibra", 3), ("madeira", 1)), ["ubim"] = Mato("Ubim", ("palha", 6), ("fibra", 2)), ["heliconia"] = Mato("Helicônia", ("palha", 3), ("fibra", 4)),
            ["mamorana"] = Mato("Mamorana", ("fibra", 4), ("madeira", 1)), ["mamorana2"] = Mato("Mamorana", ("fibra", 4), ("madeira", 1)), ["capim"] = Mato("Capim", ("fibra", 4)), ["feto"] = Mato("Samambaia", ("fibra", 3)), ["feto2"] = Mato("Samambaia", ("fibra", 3)),
            ["taja"] = Mato("Tajá", ("fibra", 3)), ["anturio"] = Mato("Antúrio", ("fibra", 2)), ["anturio2"] = Mato("Antúrio", ("fibra", 2)), ["calateia"] = Mato("Calatéia", ("fibra", 3)),
        };
        static Recurso Pedra(int n) => new Recurso { nome = "Pedra", vida = n, tipo = "pedra", raio = 0, da = new[] { ("pedra", n), ("minerio", n / 5) }, colhe = null };
    }

    [Serializable]
    public class Pilha
    {
        public string id;
        public int n;
        public float uso; // desgaste (ferramentas) ou goles gastos (cantil)
        public Pilha() { }
        public Pilha(string id, int n) { this.id = id; this.n = n; }
        public Item Item => Catalogo.Itens[id];
    }

    /// <summary>Mochila, baú ou bolsa de animal.</summary>
    [Serializable]
    public class Inventario
    {
        public Pilha[] casas;
        public float pesoMax = 100;
        [NonSerialized] public Action mudou;
        public Inventario() : this(30) { }
        public Inventario(int n) { casas = new Pilha[n]; }

        public static bool Vazia(Pilha p) => p == null || string.IsNullOrEmpty(p.id) || p.n <= 0;
        public int Conta(string id) => casas.Where(c => !Vazia(c) && c.id == id).Sum(c => c.n);
        public float Peso => casas.Where(c => !Vazia(c)).Sum(c => c.n * c.Item.peso);

        /// <summary>Guarda e devolve quantos não couberam.</summary>
        public int Poe(string id, int n, float uso = 0)
        {
            int max = Catalogo.Itens[id].pilha;
            if (max > 1)
                foreach (var c in casas)
                    if (n > 0 && !Vazia(c) && c.id == id && c.n < max) { int k = Math.Min(n, max - c.n); c.n += k; n -= k; }
            for (int i = 0; i < casas.Length && n > 0; i++)
                if (Vazia(casas[i])) { int k = Math.Min(n, max); casas[i] = new Pilha(id, k) { uso = uso }; n -= k; }
            mudou?.Invoke();
            return n;
        }

        public bool Tira(string id, int n)
        {
            if (Conta(id) < n) return false;
            for (int i = casas.Length - 1; i >= 0 && n > 0; i--)
                if (!Vazia(casas[i]) && casas[i].id == id) { int k = Math.Min(n, casas[i].n); casas[i].n -= k; n -= k; if (casas[i].n <= 0) casas[i] = null; }
            mudou?.Invoke();
            return true;
        }

        public void Troca(int a, Inventario outro, int b)
        {
            Pilha x = casas[a], y = outro.casas[b];
            if (ReferenceEquals(this, outro) && a == b) return;
            if (!Vazia(x) && !Vazia(y) && x.id == y.id && y.n < y.Item.pilha) { int k = Math.Min(x.n, y.Item.pilha - y.n); y.n += k; x.n -= k; if (x.n <= 0) casas[a] = null; }
            else { casas[a] = y; outro.casas[b] = x; }
            mudou?.Invoke();
            if (!ReferenceEquals(this, outro)) outro.mudou?.Invoke();
        }

        /// <summary>Gasta a ferramenta; quebra quando acaba. Devolve true se quebrou.</summary>
        public bool Gasta(int i, float q = 1)
        {
            var c = casas[i];
            if (Vazia(c) || c.Item.durabilidade <= 0) return false;
            c.uso += q;
            bool quebrou = c.uso >= c.Item.durabilidade;
            if (quebrou) casas[i] = null;
            mudou?.Invoke();
            return quebrou;
        }

        public bool Pode(Receita r, int nivel, bool bancada, bool fogueira) =>
            nivel >= r.nivel && (r.onde == "maos" || (r.onde == "bancada" && bancada) || (r.onde == "fogueira" && fogueira)) && r.pede.All(x => Conta(x.id) >= x.n);

        public bool Fabrica(Receita r, int nivel, bool bancada, bool fogueira)
        {
            if (!Pode(r, nivel, bancada, fogueira)) return false;
            foreach (var (id, n) in r.pede) Tira(id, n);
            int sobra = Poe(r.faz, r.qtd);
            if (sobra > 0) { Tira(r.faz, r.qtd - sobra); foreach (var (id, n) in r.pede) Poe(id, n); return false; }
            return true;
        }
    }
}
