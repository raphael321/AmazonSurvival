using System;

namespace AmazonSurvival
{
    /// <summary>Vida, energia, fome, sede, fôlego, experiência e pontos de atributo.</summary>
    [Serializable]
    public class Vitais
    {
        public float vida = 100, vidaMax = 100, energia = 100, energiaMax = 100, fome = 100, sede = 100, folego = 100;
        public float xp;
        public int nivel = 1, pontos;
        public float forca = 1; // multiplica o dano corpo a corpo
        public bool morto;
        [NonSerialized] public Action subiu;

        /// <summary>Por minuto: a fome acaba em ~25 min e a sede em ~17 min parado.</summary>
        const float FOME = 4f / 60, SEDE = 6f / 60;
        public static float XpPara(int nivel) => 20 * nivel * (nivel + 1) / 2f;

        public void Passa(float dt, bool correndo, bool nadando, bool submerso, bool noite)
        {
            if (morto) return;
            float esforco = correndo || nadando ? 1.8f : 1f;
            fome = Math.Max(0, fome - FOME * esforco * dt);
            sede = Math.Max(0, sede - SEDE * esforco * (noite ? 0.7f : 1.15f) * dt);
            if (correndo) energia -= 9 * dt; else if (nadando) energia -= 4 * dt; else energia += (fome > 0 && sede > 0 ? 16 : 6) * dt;
            energia = Prende(energia, energiaMax);
            folego = Prende(folego + (submerso ? -4 : 30) * dt, 100);
            float perda = (fome <= 0 ? 0.6f : 0) + (sede <= 0 ? 1f : 0) + (folego <= 0 ? 8 : 0);
            if (perda > 0) Fere(perda * dt, 0);
            else if (fome > 30 && sede > 30) vida = Math.Min(vidaMax, vida + 0.7f * dt);
        }

        static float Prende(float v, float max) => v < 0 ? 0 : v > max ? max : v;

        /// <summary>Armadura reduz com ganho decrescente: 25 pontos cortam metade do dano.</summary>
        public float Fere(float dano, float armadura)
        {
            if (morto) return 0;
            float d = dano * 25 / (25 + Math.Max(0, armadura));
            vida -= d;
            if (vida <= 0) { vida = 0; morto = true; }
            return d;
        }

        public bool Come(Item i)
        {
            if (i.tipo != Tipo.Comida || morto) return false;
            fome = Prende(fome + i.fome, 100);
            sede = Prende(sede + i.sede, 100);
            if (i.vida < 0) Fere(-i.vida, 0); else vida = Math.Min(vidaMax, vida + i.vida);
            return true;
        }
        public void Bebe(float q) => sede = Prende(sede + q, 100);

        public void Ganha(float q)
        {
            xp += q;
            while (xp >= XpPara(nivel)) { xp -= XpPara(nivel); nivel++; pontos++; subiu?.Invoke(); }
        }

        public bool Melhora(string atributo)
        {
            if (pontos <= 0) return false;
            switch (atributo)
            {
                case "vida": vidaMax += 10; vida += 10; break;
                case "energia": energiaMax += 10; break;
                case "forca": forca += 0.08f; break;
                default: return false;
            }
            pontos--;
            return true;
        }

        public void Renasce() { morto = false; vida = vidaMax * 0.6f; fome = Math.Max(fome, 45); sede = Math.Max(sede, 45); folego = 100; energia = energiaMax; }
    }

    /// <summary>Relógio do mundo. Um dia dura 24 minutos; a noite passa mais rápido.</summary>
    [Serializable]
    public class Relogio
    {
        public int dia = 1;
        public float hora = 7;
        public bool Noite => hora < 5.6f || hora > 18.4f;
        public void Passa(float dt) { hora += dt / 60f * (Noite ? 1.5f : 0.85f); while (hora >= 24) { hora -= 24; dia++; } }
        public void Dorme() { if (hora > 6) dia++; hora = 6; }
    }

    public enum Dieta { Herbivoro, Carnivoro }

    public sealed class Especie
    {
        public string id, nome;
        public Dieta dieta;
        public float vida, dano, andar, correr, comprimento, visao = 28, alcance = 2;
        public bool rodeia, montavel, aquatico, noturno;
        public string[] gosta; // o melhor primeiro
        public float doma; // porções do melhor alimento
        public float torporMax = 100;
        public (string id, int n)[] da;
        public Ambiente[] onde;
        public float raridade = 1;
        public string aviso;

        public static readonly Especie[] Todas =
        {
            new Especie { id = "onca", nome = "Onça-pintada", dieta = Dieta.Carnivoro, vida = 160, dano = 16, andar = 1.6f, correr = 9, comprimento = 2.1f, visao = 30, rodeia = true, montavel = true, noturno = true,
                gosta = new[] { "carne_crua", "peixe_cru" }, doma = 9, torporMax = 140, da = new[] { ("carne_crua", 6), ("couro", 5) }, onde = new[] { Ambiente.Terra, Ambiente.Varzea, Ambiente.Buritizal }, raridade = 0.7f },
            new Especie { id = "cobra", nome = "Jararaca", dieta = Dieta.Carnivoro, vida = 25, dano = 9, andar = 0.6f, correr = 2.6f, comprimento = 1.7f, visao = 5, alcance = 1.6f,
                gosta = new[] { "carne_crua" }, doma = 3, torporMax = 30, da = new[] { ("carne_crua", 1), ("couro", 1) }, onde = new[] { Ambiente.Terra, Ambiente.Varzea, Ambiente.Clareira, Ambiente.Igapo } },
            new Especie { id = "sucuri", nome = "Sucuri", dieta = Dieta.Carnivoro, vida = 260, dano = 20, andar = 0.7f, correr = 3.2f, comprimento = 6, visao = 9, alcance = 3, aquatico = true,
                gosta = new[] { "carne_crua", "peixe_cru" }, doma = 12, torporMax = 200, da = new[] { ("carne_crua", 8), ("couro", 10) }, onde = new[] { Ambiente.Igapo, Ambiente.Lago, Ambiente.Igarape }, raridade = 0.4f },
            new Especie { id = "amazonssauro", nome = "Amazonssauro", dieta = Dieta.Herbivoro, vida = 900, dano = 45, andar = 1.4f, correr = 4.5f, comprimento = 11, visao = 22, alcance = 5, montavel = true,
                gosta = new[] { "buriti", "acai", "camucamu" }, doma = 30, torporMax = 600, da = new[] { ("carne_crua", 30), ("couro", 24) }, onde = new[] { Ambiente.Terra, Ambiente.Clareira, Ambiente.Varzea }, raridade = 0.5f },
            new Especie { id = "oxalaia", nome = "Oxalaia", dieta = Dieta.Carnivoro, vida = 1100, dano = 55, andar = 1.8f, correr = 7.5f, comprimento = 12, visao = 32, alcance = 5.5f, rodeia = true, montavel = true, aquatico = true,
                gosta = new[] { "peixe_cru", "carne_crua" }, doma = 34, torporMax = 800, da = new[] { ("carne_crua", 34), ("couro", 26) }, onde = new[] { Ambiente.Praia, Ambiente.Varzea, Ambiente.Igapo }, raridade = 0.14f },
            new Especie { id = "pycnonemosaurus", nome = "Pycnonemosaurus", dieta = Dieta.Carnivoro, vida = 700, dano = 42, andar = 1.8f, correr = 8.5f, comprimento = 8, visao = 34, alcance = 4, rodeia = true, montavel = true,
                gosta = new[] { "carne_crua" }, doma = 26, torporMax = 500, da = new[] { ("carne_crua", 24), ("couro", 20) }, onde = new[] { Ambiente.Terra, Ambiente.Clareira, Ambiente.Serra }, raridade = 0.16f },
        };
        public static Especie Por(string id) => Array.Find(Todas, e => e.id == id);
    }

    /// <summary>
    /// Doma no espírito do gênero: o animal precisa estar dormindo (torpor) ou, se for herbívoro e estiver calmo,
    /// aceita comida na mão. Comida preferida rende mais; machucar durante o processo derruba a confiança.
    /// </summary>
    [Serializable]
    public class Doma
    {
        public string especie;
        public float progresso, torpor, espera, confianca = 1;
        public bool dormindo, domado;
        Especie E => Especie.Por(especie);
        public Doma() { }
        public Doma(string e) { especie = e; }

        public void Passa(float dt)
        {
            espera = Math.Max(0, espera - dt);
            if (domado) { torpor = 0; dormindo = false; return; }
            torpor = Math.Max(0, torpor - (dormindo ? 0.6f : 2f) * dt);
            if (dormindo && torpor <= 0) { dormindo = false; progresso = Math.Max(0, progresso - 0.35f); }
        }
        public void Entorpece(float q) { if (domado) return; torpor = Math.Min(E.torporMax * 1.3f, torpor + q); if (torpor >= E.torporMax) dormindo = true; }
        public void Machucado() { if (!domado) confianca = Math.Max(0.3f, confianca - 0.12f); }

        public bool Aceita(string comida, bool calmo) => !domado && espera <= 0 && Array.IndexOf(E.gosta, comida) >= 0 && (dormindo || (E.dieta == Dieta.Herbivoro && calmo));

        /// <summary>Dá uma porção. Devolve true se comeu.</summary>
        public bool Alimenta(string comida, bool calmo)
        {
            if (!Aceita(comida, calmo)) return false;
            int k = Array.IndexOf(E.gosta, comida);
            progresso += (k == 0 ? 1f : k == 1 ? 0.6f : 0.4f) * confianca / E.doma;
            espera = dormindo ? 2f : 5f;
            if (progresso >= 1) { progresso = 1; domado = true; dormindo = false; torpor = 0; }
            return true;
        }
    }
}
