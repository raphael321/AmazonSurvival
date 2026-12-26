using System.Collections.Generic;
using UnityEngine;

namespace AmazonSurvival
{
    /// <summary>
    /// Todo o som do jogo. Golpes e vozes saem do lugar onde acontecem; a mata muda com a hora, o vento, a distância da água
    /// e se cala quando um predador está caçando por perto. Os arquivos vêm de tools/sons (nome_1, nome_2... são variações).
    /// </summary>
    public sealed class Som : MonoBehaviour
    {
        static Som I;
        const int VOZES = 26;
        readonly Dictionary<string, AudioClip[]> grupos = new Dictionary<string, AudioClip[]>();
        readonly Dictionary<string, int> ultimo = new Dictionary<string, int>();
        readonly AudioSource[] vozes = new AudioSource[VOZES];
        readonly float[] inicio = new float[VOZES];
        readonly List<(AudioSource fonte, float vol)> lacos = new List<(AudioSource, float)>();
        readonly Dictionary<string, AudioSource> camadas = new Dictionary<string, AudioSource>();
        AudioSource tela;
        Transform orelha;
        AudioLowPassFilter abafa;
        AnimationCurve queda;

        // ---------- volume, guardado entre partidas ----------
        static float geral = -1, mata = -1;
        public static float Geral { get => geral < 0 ? geral = PlayerPrefs.GetFloat("som_geral", 0.8f) : geral; set { geral = Mathf.Clamp01(value); PlayerPrefs.SetFloat("som_geral", geral); } }
        public static float Mata { get => mata < 0 ? mata = PlayerPrefs.GetFloat("som_mata", 0.8f) : mata; set { mata = Mathf.Clamp01(value); PlayerPrefs.SetFloat("som_mata", mata); } }

        void Awake()
        {
            I = this;
            var juntos = new Dictionary<string, List<AudioClip>>();
            foreach (var c in Jogo.I.acervo.sons ?? new AudioClip[0])
            {
                if (!c) continue;
                string n = c.name;
                int k = n.LastIndexOf('_');
                if (k > 0 && int.TryParse(n.Substring(k + 1), out _)) n = n.Substring(0, k);
                if (!juntos.TryGetValue(n, out var l)) juntos[n] = l = new List<AudioClip>();
                l.Add(c);
            }
            foreach (var p in juntos) grupos[p.Key] = p.Value.ToArray();
            // o som cai depressa nos primeiros metros e some de vez no alcance
            queda = new AnimationCurve();
            for (int i = 0; i <= 10; i++) { float x = i / 10f; queda.AddKey(new Keyframe(x, (1 - x) * (1 - x) / (1 + 5 * x))); }
            for (int i = 0; i < queda.length; i++) queda.SmoothTangents(i, 0);
            for (int i = 0; i < VOZES; i++) vozes[i] = Fonte(transform, "Voz");
            tela = new GameObject("Tela").AddComponent<AudioSource>();
            tela.transform.SetParent(transform, false);
            tela.playOnAwake = false;
            tela.ignoreListenerPause = true; // os botões soam também na pausa
            foreach (var n in new[] { "amb_dia", "amb_noite", "amb_vento", "amb_rio", "amb_corredeira", "amb_fundo", "coracao" })
            {
                if (!grupos.TryGetValue(n, out var g)) continue;
                var f = new GameObject(n).AddComponent<AudioSource>();
                f.transform.SetParent(transform, false);
                f.clip = g[0]; f.loop = true; f.volume = 0; f.playOnAwake = false; f.priority = 0;
                camadas[n] = f;
            }
            // os ouvidos ficam perto da cabeça do personagem, virados para onde a câmera olha: assim o passo não soa longe
            if (Jogo.I.cam.TryGetComponent<AudioListener>(out var naCamera)) naCamera.enabled = false;
            orelha = new GameObject("Ouvidos").transform;
            orelha.SetParent(transform, false);
            orelha.gameObject.AddComponent<AudioListener>();
            abafa = orelha.gameObject.AddComponent<AudioLowPassFilter>();
            abafa.cutoffFrequency = 620;
            abafa.enabled = false;
        }
        void OnDestroy() { if (I == this) { I = null; AudioListener.pause = false; } }

        AudioSource Fonte(Transform pai, string nome)
        {
            var a = new GameObject(nome).AddComponent<AudioSource>();
            a.transform.SetParent(pai, false);
            a.playOnAwake = false;
            a.spatialBlend = 1;
            a.dopplerLevel = 0;
            a.spread = 25;
            a.rolloffMode = AudioRolloffMode.Custom;
            a.SetCustomCurve(AudioSourceCurveType.CustomRolloff, queda);
            return a;
        }

        // ---------- tocar ----------
        public static bool Tem(string nome) => I && I.grupos.ContainsKey(nome);

        AudioClip Sorteia(string nome)
        {
            if (!grupos.TryGetValue(nome, out var g)) return null;
            int i = g.Length == 1 ? 0 : Random.Range(0, g.Length);
            // nunca a mesma variação duas vezes seguidas
            if (g.Length > 1 && ultimo.TryGetValue(nome, out int u) && u == i) i = (i + 1) % g.Length;
            ultimo[nome] = i;
            return g[i];
        }

        /// <summary>Toca no lugar. "alcance" é a distância, em metros, em que ele some; "tom" abaixo de 1 é mais grave.</summary>
        public static AudioSource Toca(string nome, Vector3 p, float vol = 1, float alcance = 35, float tom = 1, float varia = 0.07f)
        {
            if (!I) return null;
            if ((p - I.orelha.position).sqrMagnitude > alcance * alcance) return null;
            var c = I.Sorteia(nome);
            if (!c) return null;
            // sem voz livre, a mais antiga cede o lugar
            int v = -1, velha = 0;
            for (int i = 0; i < VOZES && v < 0; i++) { if (!I.vozes[i].isPlaying) v = i; else if (I.inicio[i] < I.inicio[velha]) velha = i; }
            if (v < 0) v = velha;
            var a = I.vozes[v];
            a.Stop();
            a.transform.position = p;
            a.clip = c;
            a.maxDistance = alcance;
            a.volume = vol * Random.Range(0.88f, 1);
            a.pitch = tom * Random.Range(1 - varia, 1 + varia);
            a.priority = alcance > 60 ? 60 : 128;
            a.Play();
            I.inicio[v] = Time.unscaledTime;
            return a;
        }

        /// <summary>Som sem lugar: botões, janela, recompensa.</summary>
        public static void Tela(string nome, float vol = 1) { if (I && I.Sorteia(nome) is AudioClip c && c) I.tela.PlayOneShot(c, vol); }

        /// <summary>Som contínuo preso a um objeto (fogueira, tocha). Some junto com ele.</summary>
        public static void Laco(Transform pai, string nome, float vol, float alcance)
        {
            if (!I || !I.grupos.TryGetValue(nome, out var g)) return;
            var a = I.Fonte(pai, "Som");
            a.clip = g[0]; a.loop = true; a.maxDistance = alcance; a.volume = vol;
            a.time = Random.value * g[0].length * 0.9f;
            a.Play();
            I.lacos.Add((a, vol));
        }

        // ---------- chão ----------
        static readonly RaycastHit[] chao = new RaycastHit[8];
        /// <summary>De que é feito o chão neste ponto: folha, capim, areia, pedra, madeira, lama ou agua.</summary>
        public static string Piso(Vector3 p)
        {
            var m = Jogo.I.mundo;
            float h = m.Altura(p.x, p.z);
            int n = Physics.RaycastNonAlloc(p + Vector3.up * 0.4f, Vector3.down, chao, 0.9f, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore);
            string s = null;
            float perto = float.MaxValue;
            for (int i = 0; i < n; i++)
            {
                if (chao[i].distance >= perto) continue;
                var c = chao[i].collider;
                if (c.GetComponentInParent<Criatura>() || c.GetComponentInParent<Jogador>()) continue;
                perto = chao[i].distance;
                s = c is TerrainCollider ? null
                    : c.GetComponentInParent<PecaViva>() || c.GetComponentInParent<MovelVivo>() ? "madeira"
                    : c.GetComponentInParent<PlantaViva>() is PlantaViva v && v ? (v.especie.StartsWith("pedra") || v.especie.StartsWith("matacao") ? "pedra" : "madeira") : null;
            }
            if (s != null) return s;
            if (p.y < -0.06f) return "agua";
            var q = m.ChaoEm(p.x, p.z, m.Inclinacao(p.x, p.z));
            float melhor = q.folhas; s = "folha";
            void V(float peso, string nome) { if (peso > melhor) { melhor = peso; s = nome; } }
            V(q.capim, "capim"); V(q.lama, h < 0.7f ? "lama" : "folha"); V(q.areia, "areia"); V(q.rocha, "pedra"); V(q.laterita, "areia");
            return s;
        }

        // ---------- a mata em volta ----------
        float tCanto = 5, tAgua, silencio, perigo, tPerigo, vAgua, vAguaAlvo, ladoAgua, ladoAlvo;
        bool corre, primeira = true;
        string cantou;
        static readonly (string nome, float peso, float de, float ate)[] CANTOS =
        {
            ("dia_japu", 3, 5.5f, 17.5f), ("dia_ave", 3, 5.2f, 18.2f), ("dia_pombo", 2, 6, 17.5f), ("dia_picapau", 1.6f, 6, 17),
            ("dia_cigarra", 2, 10.5f, 18.4f), ("dia_zogue", 0.8f, 5.5f, 9.5f), ("dia_bugio", 1.6f, 4.8f, 8.5f), ("dia_bugio", 0.9f, 16, 18.6f),
            ("noite_sapo", 3, 18.2f, 5.4f), ("noite_ra", 3, 18, 5.6f),
        };

        void Update()
        {
            var j = Jogo.I;
            float dt = Time.unscaledDeltaTime;
            AudioListener.volume = Geral;
            AudioListener.pause = Time.timeScale == 0;
            if (AudioListener.pause || j.relogio == null || !j.jogador) return;
            var cam = j.cam.transform;
            var pj = j.jogador.transform.position;
            float h = j.relogio.hora;
            bool jogando = j.fase == Fase.Jogando || j.fase == Fase.Morto;

            if ((tPerigo -= dt) < 0) { tPerigo = 0.6f; perigo = jogando && Cacando(pj, 34) ? 1 : 0; }
            silencio = Mathf.MoveTowards(silencio, perigo, dt * (perigo > silencio ? 0.45f : 0.12f)); // cala depressa, volta devagar

            bool fundo = cam.position.y < -0.02f && j.mundo.Altura(cam.position.x, cam.position.z) < -0.05f;
            abafa.enabled = fundo;
            if ((tAgua -= dt) < 0) { tAgua = 0.35f; OuveAgua(cam); }
            vAgua = primeira ? vAguaAlvo : Mathf.MoveTowards(vAgua, vAguaAlvo, dt * 0.6f);
            ladoAgua = Mathf.Lerp(ladoAgua, ladoAlvo, dt * 3);

            float dia = Mathf.SmoothStep(0, 1, Mathf.InverseLerp(5, 6.3f, h)) * (1 - Mathf.SmoothStep(0, 1, Mathf.InverseLerp(17.7f, 18.9f, h)));
            float seca = fundo ? 0.12f : 1, vivo = 1 - silencio * 0.75f, tudo = Mata * (j.fase == Fase.Carregando ? 0.5f : 1);
            float rajada = 0.75f + 0.5f * Mathf.PerlinNoise(Time.time * 0.05f, 3); // a mesma conta que balança as folhas (Ceu.cs)
            var amb = j.mundo.AmbienteEm(cam.position.x, cam.position.z);
            float aberto = amb == Ambiente.Terra || amb == Ambiente.Igapo || amb == Ambiente.Varzea ? 0 : 1;
            Camada("amb_dia", 0.85f * dia * vivo * seca * tudo * (1 - aberto * 0.25f), dt);
            Camada("amb_noite", 0.8f * (1 - dia) * vivo * seca * tudo, dt);
            Camada("amb_vento", Mathf.InverseLerp(0.75f, 1.3f, rajada) * (0.3f + aberto * 0.35f) * seca * tudo, dt);
            Camada("amb_rio", corre ? 0 : vAgua * seca * tudo, dt, ladoAgua);
            Camada("amb_corredeira", corre ? vAgua * 0.7f * seca * tudo : 0, dt, ladoAgua);
            Camada("amb_fundo", fundo ? 1 : 0, dt * 4);
            float v = j.vitais == null ? 1 : j.vitais.vida / Mathf.Max(1, j.vitais.vidaMax);
            Camada("coracao", j.fase == Fase.Jogando ? Mathf.InverseLerp(0.3f, 0.08f, v) * 0.8f : 0, dt);
            primeira = false;

            for (int i = lacos.Count - 1; i >= 0; i--) if (!lacos[i].fonte) lacos.RemoveAt(i);
            if ((tCanto -= dt * vivo * vivo) < 0 && !fundo) Canta(cam.position, h, tudo);
        }

        void LateUpdate()
        {
            var cam = Jogo.I.cam.transform;
            var j = Jogo.I.jogador;
            float d = j ? Mathf.Clamp(Vector3.Dot(j.Peito + Vector3.up * 0.4f - cam.position, cam.forward), 0, 8) : 0;
            orelha.SetPositionAndRotation(cam.position + cam.forward * d * 0.75f, cam.rotation);
        }

        static bool Cacando(Vector3 p, float raio)
        {
            foreach (var c in Jogo.I.fauna.todas)
                if (c && c.Hostil && c.especie.comprimento > 1.4f && c.modo >= Criatura.Modo.Ronda && c.modo <= Criatura.Modo.Ruge && (c.transform.position - p).sqrMagnitude < raio * raio) return true;
            return false;
        }

        void Camada(string nome, float alvo, float dt, float lado = 0)
        {
            if (!camadas.TryGetValue(nome, out var f)) return;
            f.volume = primeira ? alvo : Mathf.MoveTowards(f.volume, alvo, dt * 0.5f);
            f.panStereo = lado * 0.55f;
            // camada muda não gasta processador
            if (f.volume > 0.002f) { if (!f.isPlaying) { f.time = Random.value * f.clip.length * 0.9f; f.Play(); } }
            else if (f.isPlaying) f.Stop();
        }

        // procura a água mais perto em volta da câmera: quanto mais perto, mais alto, e do lado certo
        void OuveAgua(Transform cam)
        {
            var m = Jogo.I.mundo;
            var c = cam.position;
            vAguaAlvo = 0;
            foreach (float d in new[] { 0f, 4, 8, 13, 19, 27, 36 })
                for (int k = 0; k < (d == 0 ? 1 : 10); k++)
                {
                    float a = k * Mathf.PI / 5 + d, x = c.x + Mathf.Cos(a) * d, z = c.z + Mathf.Sin(a) * d;
                    if (m.Altura(x, z) > -0.12f) continue;
                    var (cx, cz) = m.Correnteza(x, z);
                    float forca = Mathf.Sqrt(cx * cx + cz * cz);
                    corre = forca > 0.3f && forca < 0.65f; // igarapé: estreito e ligeiro
                    vAguaAlvo = Mathf.Pow(1 - d / 40, 2) * (forca < 0.1f ? 0.35f : 1); // lago é quieto
                    ladoAlvo = d < 1 ? 0 : Vector3.Dot(cam.right, new Vector3(x - c.x, 0, z - c.z).normalized);
                    return;
                }
        }

        // um bicho canta em algum lugar da mata, nunca o mesmo duas vezes seguidas
        void Canta(Vector3 c, float h, float tudo)
        {
            tCanto = Random.Range(5f, 15f);
            float soma = 0;
            bool Vale((string nome, float peso, float de, float ate) x) => x.nome != cantou && (x.de < x.ate ? h >= x.de && h < x.ate : h >= x.de || h < x.ate);
            foreach (var x in CANTOS) if (Vale(x)) soma += x.peso;
            float r = Random.value * soma;
            foreach (var x in CANTOS)
            {
                if (!Vale(x) || (r -= x.peso) > 0) continue;
                cantou = x.nome;
                float a = Random.value * Mathf.PI * 2, d = Random.Range(16f, 48f);
                bool baixo = x.nome.StartsWith("noite_");
                var p = c + new Vector3(Mathf.Cos(a) * d, baixo ? -1 : Random.Range(5f, 16f), Mathf.Sin(a) * d);
                Toca(x.nome, p, tudo, x.nome == "dia_bugio" ? 150 : 95, 1, 0.05f);
                return;
            }
        }
    }
}
