using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;
using UnityEngine.UIElements;

namespace AmazonSurvival.EditorTools
{
    /// <summary>
    /// Menu "Amazon Survival > Montar jogo": cria materiais, prefabs, terreno, céu e a cena a partir dos arquivos em Modelos/.
    /// Pode ser rodado de novo quando um modelo mudar. Tudo o que ele cria fica em Gerado/.
    /// </summary>
    public static class Montador
    {
        const string R = "Assets/AmazonSurvival/", MOD = R + "Modelos/", G = R + "Gerado/", CENA = R + "Jogo.unity";
        static readonly Dictionary<string, Material> mats = new Dictionary<string, Material>();
        static readonly StringBuilder relatorio = new StringBuilder();
        static int problemas;
        static Shader lit, vento, unlit;
        static DiffusionProfileSettings perfilFolha, perfilPele;

        [Serializable] sealed class ListaMat { public DefMat[] materiais; }
        [Serializable] sealed class DefMat { public string nome, cor, normal, tinta; public float liso, metal, forca; public bool corte, doisLados, vento; }
        [Serializable] sealed class ListaTam { public Tam[] itens; }
        [Serializable] sealed class Tam { public string nome; public float x, y, z; }

        [InitializeOnLoadMethod]
        static void PrimeiraVez()
        {
            if (Application.isBatchMode || SessionState.GetBool("amazon.perguntou", false)) return;
            SessionState.SetBool("amazon.perguntou", true);
            EditorApplication.delayCall += () =>
            {
                if (AssetDatabase.LoadAssetAtPath<Acervo>(G + "Acervo.asset")) return;
                if (EditorUtility.DisplayDialog("Amazon Survival", "O jogo ainda não foi montado neste computador.\n\nMontar agora? Leva alguns minutos na primeira vez.", "Montar", "Depois")) Monta();
            };
        }

        [MenuItem("Amazon Survival/Montar jogo", priority = 0)]
        public static void Monta()
        {
            if (EditorApplication.isPlaying) { EditorUtility.DisplayDialog("Amazon Survival", "Pare o jogo antes de montar.", "Ok"); return; }
            if (!Application.isBatchMode && !EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            relatorio.Clear(); mats.Clear(); problemas = 0;
            try
            {
                foreach (var p in new[] { "Materiais", "Prefabs", "Terreno" }) Directory.CreateDirectory(G + p);
                AssetDatabase.Refresh();
                Passo("Shader do vento", 0.02f); Shaders();
                Passo("Materiais", 0.08f); Materiais();
                var a = Asset(G + "Acervo.asset", ScriptableObject.CreateInstance<Acervo>);
                Passo("Terreno", 0.2f); Chao(a);
                Passo("Plantas", 0.3f); a.flora = Flora();
                Passo("Construções", 0.45f); a.pecas = Pecas();
                Passo("Animais", 0.55f); a.bichos = Bichos();
                Passo("Personagens", 0.65f); a.corpos = new[] { Pessoa("m"), Pessoa("f") }.Where(c => c != null).ToArray();
                Passo("Efeitos e ícones", 0.8f); Efeitos(a);
                a.icones = AssetDatabase.FindAssets("t:Texture2D", new[] { R + "Interface/Icones" }.Where(AssetDatabase.IsValidFolder).ToArray()).Select(AssetDatabase.GUIDToAssetPath).Select(AssetDatabase.LoadAssetAtPath<Texture2D>).ToArray();
                Passo("Sons", 0.86f);
                a.sons = AssetDatabase.FindAssets("t:AudioClip", new[] { R + "Sons" }.Where(AssetDatabase.IsValidFolder).ToArray()).Select(AssetDatabase.GUIDToAssetPath).Select(AssetDatabase.LoadAssetAtPath<AudioClip>).Where(c => c).ToArray();
                if (a.sons.Length == 0) Aviso("Não achei os sons em Assets/AmazonSurvival/Sons.");
                EditorUtility.SetDirty(a);
                Passo("Cena", 0.9f); Cena(a);
                AssetDatabase.SaveAssets();
            }
            catch (Exception e) { problemas++; relatorio.AppendLine("ERRO: " + e.Message); Debug.LogException(e); }
            finally { EditorUtility.ClearProgressBar(); }
            string fim = problemas == 0 ? "Jogo montado. Aperte Play (o triângulo no alto) para jogar." : $"Montado com {problemas} aviso(s). Veja a janela Console e me mande o texto.";
            Debug.Log("[Amazon Survival] " + fim + "\n" + relatorio);
            if (!Application.isBatchMode) EditorUtility.DisplayDialog("Amazon Survival", fim + (problemas > 0 ? "\n\n" + relatorio.ToString().Substring(0, Mathf.Min(700, relatorio.Length)) : ""), "Ok");
        }

        static void Passo(string s, float p) { if (!Application.isBatchMode) EditorUtility.DisplayProgressBar("Montando o Amazon Survival", s, p); }
        static void Aviso(string s) { problemas++; relatorio.AppendLine("• " + s); Debug.LogWarning("[Amazon Survival] " + s); }

        /// <summary>Reaproveita o arquivo se ele já existe, para não quebrar referências.</summary>
        static T Asset<T>(string caminho, Func<T> cria) where T : UnityEngine.Object
        {
            var t = AssetDatabase.LoadAssetAtPath<T>(caminho);
            if (t) return t;
            t = cria();
            AssetDatabase.CreateAsset(t, caminho);
            return t;
        }

        // ---------- shader ----------
        static void Shaders()
        {
            lit = Shader.Find("HDRP/Lit");
            unlit = Shader.Find("HDRP/Unlit");
            if (!lit || !unlit) throw new Exception("O HDRP não está ativo neste projeto. Abra Window > Rendering > HDRP Wizard e clique em Fix All.");
            vento = lit;
            string origem = Path.GetFullPath("Packages/com.unity.render-pipelines.high-definition/Runtime/Material/Lit/Lit.shader"), destino = G + "LitVento.shader";
            if (!File.Exists(origem)) { Aviso("Não achei o Lit.shader do HDRP; as plantas ficam sem vento."); return; }
            var s = File.ReadAllText(origem);
            // fica só o SubShader normal: o de ray tracing não passa pelo vértice
            int a = s.IndexOf("SubShader", StringComparison.Ordinal), b = a < 0 ? -1 : s.IndexOf("SubShader", a + 9, StringComparison.Ordinal), f = s.LastIndexOf("FallBack \"", StringComparison.Ordinal);
            if (b > 0 && f > b) s = s.Substring(0, b) + s.Substring(f);
            const string DADOS = "#include \"Packages/com.unity.render-pipelines.high-definition/Runtime/Material/Lit/LitData.hlsl\"";
            if (!s.Contains(DADOS)) { Aviso("O Lit.shader mudou de formato; as plantas ficam sem vento."); return; }
            s = s.Replace("Shader \"HDRP/Lit\"", "Shader \"AmazonSurvival/Lit Vento\"").Replace(DADOS, DADOS + "\n            #include \"" + R + "Shaders/Vento.hlsl\"");
            int h = s.IndexOf("HLSLINCLUDE", StringComparison.Ordinal);
            s = s.Insert(h + "HLSLINCLUDE".Length, "\n    #define HAVE_MESH_MODIFICATION");
            if (!File.Exists(destino) || File.ReadAllText(destino) != s) { File.WriteAllText(destino, s); AssetDatabase.ImportAsset(destino, ImportAssetOptions.ForceSynchronousImport); }
            var v = AssetDatabase.LoadAssetAtPath<Shader>(destino);
            if (!v || ShaderUtil.ShaderHasError(v))
            {
                Aviso("O shader do vento não compilou; usei o HDRP/Lit comum (sem vento).");
                if (v) foreach (var m in ShaderUtil.GetShaderMessages(v).Take(3)) relatorio.AppendLine($"   {m.message} ({Path.GetFileName(m.file)}:{m.line})");
            }
            else vento = v;
        }

        // ---------- materiais ----------
        static Texture2D Tex(string caminho)
        {
            if (string.IsNullOrEmpty(caminho)) return null;
            string p = caminho.StartsWith("Assets/") ? caminho : caminho.StartsWith("../") ? MOD + caminho.Substring(3) : MOD + "Texturas/" + caminho;
            var t = AssetDatabase.LoadAssetAtPath<Texture2D>(p);
            if (!t) Aviso("Textura não encontrada: " + p);
            return t;
        }

        static Material Mat(string nome, Shader sh, Action<Material> ajusta)
        {
            var m = Asset(G + "Materiais/" + nome + ".mat", () => new Material(sh == vento ? lit : sh));
            // as palavras-chave do HDRP só são calculadas no shader original; depois troca para a cópia com vento
            m.shader = sh == vento ? lit : sh;
            ajusta(m);
            m.enableInstancing = true;
            HDMaterial.ValidateMaterial(m);
            if (sh == vento && vento != lit)
            {
                int fila = m.renderQueue;
                m.shader = vento;
                m.renderQueue = fila;
                m.SetShaderPassEnabled("MotionVectors", true);
            }
            EditorUtility.SetDirty(m);
            mats[nome] = m;
            return m;
        }

        static void Lit(Material m, Texture2D cor, Texture2D normal, Color tinta, float liso, float metal = 0, bool corte = false, bool doisLados = false, float forca = 1)
        {
            m.SetTexture("_BaseColorMap", cor);
            m.SetColor("_BaseColor", tinta);
            m.SetTexture("_NormalMap", normal);
            m.SetFloat("_NormalScale", forca);
            m.SetFloat("_Smoothness", liso);
            m.SetFloat("_Metallic", metal);
            m.SetFloat("_DoubleSidedEnable", doisLados ? 1 : 0);
            m.doubleSidedGI = doisLados;
            m.SetFloat("_DoubleSidedNormalMode", 1); // espelha a normal no verso
            HDMaterial.SetAlphaClipping(m, corte);
            HDMaterial.SetAlphaCutoff(m, 0.4f);
        }

        /// <summary>Textura que pode não existir: relevo e máscara feitos por tools/materiais/realismo.py.</summary>
        static Texture2D Se(string p) => File.Exists(p) ? AssetDatabase.LoadAssetAtPath<Texture2D>(p) : null;

        /// <summary>Máscara (sombra das frestas e brilho) e trama fina que se repete por cima da textura.</summary>
        static void Fino(Material m, Texture2D mascara, string trama, float vezes, float forca)
        {
            m.SetTexture("_MaskMap", mascara);
            m.SetFloat("_SmoothnessRemapMin", 0); m.SetFloat("_SmoothnessRemapMax", 1);
            m.SetFloat("_AORemapMin", 0); m.SetFloat("_AORemapMax", 1);
            var t = trama == null ? null : AssetDatabase.LoadAssetAtPath<Texture2D>(MOD + "Detalhe/" + trama + "_dt.png");
            if (trama != null && !t) Aviso("Falta a trama " + trama);
            m.SetTexture("_DetailMap", t);
            m.SetTextureScale("_DetailMap", Vector2.one * vezes);
            m.SetFloat("_DetailNormalScale", forca);
            m.SetFloat("_DetailAlbedoScale", 0.8f);
            m.SetFloat("_DetailSmoothnessScale", 0.8f);
        }

        // trama de cada peça de roupa: qual e quantas vezes ela se repete na textura
        static (string trama, float vezes, float forca) Pano(string peca)
        {
            switch (peca)
            {
                case "camiseta": case "base_top": case "base_short": case "calca_la": case "tenis": return ("malha", 22, 0.8f);
                case "bota_cano": case "bota_couro": case "luva": return ("couro", 9, 0.8f);
                case "camisa_social": case "calca_cargo": case "jeans": case "jaqueta_campo": case "macacao": case "chapeu": case "chapeu_mata": return ("sarja", 36, 0.45f);
                default: return (null, 1, 0);
            }
        }

        // couro, escama ou pelo de cada animal
        static (string trama, float vezes, float forca) Couro(string bicho)
        {
            switch (bicho)
            {
                case "onca": return ("pelo", 12, 0.4f);
                case "sucuri": return ("escama", 26, 0.9f);
                case "amazonssauro": case "oxalaia": case "pycnonemosaurus": return ("escama", 15, 0.8f);
                default: return (null, 1, 0);
            }
        }

        static DiffusionProfileSettings Perfil(string nome, Color alcance, Color transmite, Vector2 espessura)
        {
            var p = Asset(G + nome + ".asset", ScriptableObject.CreateInstance<DiffusionProfileSettings>);
            p.scatteringDistance = alcance;
            p.transmissionTint = transmite;
            var so = new SerializedObject(p);
            var e = so.FindProperty("profile.thicknessRemap");
            if (e != null) { e.vector2Value = espessura; so.ApplyModifiedPropertiesWithoutUndo(); }
            // o HDRP identifica o perfil por um número que só é criado ao salvar
            EditorUtility.SetDirty(p);
            AssetDatabase.SaveAssets();
            AssetDatabase.ImportAsset(G + nome + ".asset", ImportAssetOptions.ForceUpdate);
            p = AssetDatabase.LoadAssetAtPath<DiffusionProfileSettings>(G + nome + ".asset");
            uint Numero() => new SerializedObject(p).FindProperty("profile.hash")?.uintValue ?? 0;
            if (Numero() == 0)
            {
                // é o que o menu do próprio HDRP chama ao criar um perfil
                typeof(DiffusionProfileSettings).Assembly.GetType("UnityEditor.Rendering.HighDefinition.DiffusionProfileHashTable")?.GetMethod("UpdateDiffusionProfileHashNow")?.Invoke(null, new object[] { p });
                AssetDatabase.SaveAssets();
                if (Numero() == 0) Aviso(nome + ": sem número de perfil; folhas e pele ficam sem luz por dentro. Rode Montar jogo de novo.");
            }
            return p;
        }

        static Color Cor(string s) => ColorUtility.TryParseHtmlString(s, out var c) ? c : Color.white;

        static void Materiais()
        {
            perfilFolha = Perfil("PerfilFolha", new Color(0.35f, 0.5f, 0.12f), new Color(0.62f, 0.85f, 0.3f), new Vector2(0, 0.6f));
            perfilPele = Perfil("PerfilPele", new Color(0.75f, 0.26f, 0.15f), new Color(0.9f, 0.45f, 0.35f), new Vector2(0, 5));
            var l = JsonUtility.FromJson<ListaMat>(File.ReadAllText(MOD + "materiais.json"));
            foreach (var d in l.materiais)
                Mat(d.nome, d.vento ? vento : lit, m =>
                {
                    Lit(m, Tex(d.cor), Tex(d.normal), Cor(d.tinta), d.liso, d.metal, d.corte, d.doisLados, d.forca <= 0 ? 1 : d.forca);
                    if (d.cor != null && d.cor.StartsWith("../Criaturas/"))
                    {
                        var c = Couro(d.nome);
                        Fino(m, Se(MOD + "Criaturas/Texturas/" + d.nome + "_m.png"), c.trama, c.vezes, c.forca);
                    }
                    // copa, capim e planta distante já nascem com a normal virada para fora: espelhar no verso deixava metade das folhas preta
                    if (d.nome == "folhagem" || d.nome == "longe") m.SetFloat("_DoubleSidedNormalMode", 2);
                    if (!d.vento || !d.doisLados) return;
                    // folha contra o sol fica acesa por dentro
                    m.SetMaterialType(MaterialId.LitTranslucent);
                    HDMaterial.SetDiffusionProfile(m, perfilFolha);
                    m.SetFloat("_Thickness", 0.35f);
                });
        }

        static string Limpo(string n)
        {
            n = n.Replace(" (Instance)", "");
            int p = n.LastIndexOf('.');
            if (p > 0 && n.Length - p == 4 && int.TryParse(n.Substring(p + 1), out _)) n = n.Substring(0, p); // "tabua.001"
            return n.EndsWith("_u") ? n.Substring(0, n.Length - 2) : n;
        }

        /// <summary>Troca os materiais do FBX pelos nossos, pelo nome.</summary>
        static void Veste(Renderer r, Func<string, Material> acha)
        {
            var l = r.sharedMaterials;
            for (int i = 0; i < l.Length; i++)
            {
                string n = l[i] ? Limpo(l[i].name) : "";
                var m = acha(n);
                if (m) l[i] = m; else Aviso($"{r.name}: material \"{n}\" não está em materiais.json");
            }
            r.sharedMaterials = l;
        }
        static Material Nosso(string n) => mats.TryGetValue(n, out var m) ? m : null;

        // ---------- prefabs ----------
        static GameObject Novo(string fbx, out GameObject modelo)
        {
            var orig = AssetDatabase.LoadAssetAtPath<GameObject>(fbx);
            if (!orig) { Aviso("Modelo não importado: " + fbx); modelo = null; return null; }
            var raiz = new GameObject(Path.GetFileNameWithoutExtension(fbx));
            modelo = (GameObject)PrefabUtility.InstantiatePrefab(orig, raiz.transform);
            return raiz;
        }
        static Bounds Caixa(GameObject g)
        {
            var b = new Bounds();
            bool tem = false;
            foreach (var r in g.GetComponentsInChildren<Renderer>())
            {
                var c = r.bounds;
                if (r is SkinnedMeshRenderer s)
                {
                    // a caixa de uma malha com ossos gira com o osso raiz e infla; mede os vértices de verdade
                    var m = new Mesh();
                    s.BakeMesh(m, true);
                    var v = m.vertices;
                    if (v.Length > 0) c = GeometryUtility.CalculateBounds(v, s.transform.localToWorldMatrix);
                    UnityEngine.Object.DestroyImmediate(m);
                }
                if (tem) b.Encapsulate(c); else { b = c; tem = true; }
            }
            return b;
        }
        static Dictionary<string, Tam> tamanhos;
        /// <summary>Compara com o tamanho medido no Blender: pega erro de escala ou de eixo na importação.</summary>
        static Vector3 Confere(string nome, GameObject g)
        {
            tamanhos ??= JsonUtility.FromJson<ListaTam>(File.ReadAllText(MOD + "tamanhos.json")).itens.ToDictionary(t => t.nome);
            var s = Caixa(g).size;
            if (tamanhos.TryGetValue(nome, out var t) && (Fora(s.x, t.x) || Fora(s.y, t.y) || Fora(s.z, t.z))) Aviso($"{nome}: tamanho {s.x:0.0} x {s.y:0.0} x {s.z:0.0} m, esperado {t.x:0.0} x {t.y:0.0} x {t.z:0.0}");
            return s;
        }
        static bool Fora(float a, float b) => Mathf.Abs(a - b) > 0.12f + b * 0.15f;

        static Acervo.Par Salva(GameObject g, Vector3 tam)
        {
            var p = PrefabUtility.SaveAsPrefabAsset(g, G + "Prefabs/" + g.name + ".prefab", out bool ok);
            if (!ok) Aviso("Não consegui salvar o prefab " + g.name);
            string n = g.name;
            UnityEngine.Object.DestroyImmediate(g);
            return new Acervo.Par { nome = n, prefab = p, tamanho = tam };
        }
        static string[] Fbx(string pasta) => Directory.GetFiles(MOD + pasta, "*.fbx").Select(p => p.Replace('\\', '/')).OrderBy(p => p).ToArray();

        static Acervo.Par[] Flora()
        {
            var l = new List<Acervo.Par>();
            foreach (var f in Fbx("Flora"))
            {
                var g = Novo(f, out var modelo);
                if (!g) continue;
                foreach (var velho in g.GetComponentsInChildren<LODGroup>()) UnityEngine.Object.DestroyImmediate(velho);
                var rs = g.GetComponentsInChildren<MeshRenderer>();
                foreach (var r in rs) { Veste(r, Nosso); r.lightProbeUsage = LightProbeUsage.Off; r.motionVectorGenerationMode = MotionVectorGenerationMode.Object; }
                MeshRenderer Nivel(int i) => rs.FirstOrDefault(r => r.name.EndsWith("_LOD" + i));
                var n0 = Nivel(0) ?? rs.FirstOrDefault();
                if (!n0) { UnityEngine.Object.DestroyImmediate(g); continue; }
                var tam = n0.bounds.size;
                Confere("flora_" + g.name, n0.gameObject);
                Catalogo.Recursos.TryGetValue(g.name, out var rec);
                bool arvore = rec != null && rec.tipo == "madeira" && !g.name.StartsWith("tronco"), mato = rec != null && rec.tipo == "mato";
                var lods = new List<LOD>();
                if (arvore)
                {
                    lods.Add(new LOD(0.42f, new Renderer[] { n0 }));
                    if (Nivel(1)) lods.Add(new LOD(Nivel(2) ? 0.11f : 0.012f, new Renderer[] { Nivel(1) }));
                    if (Nivel(2)) lods.Add(new LOD(0.012f, new Renderer[] { Nivel(2) }));
                }
                else
                {
                    lods.Add(new LOD(Nivel(1) ? 0.16f : 0.012f, new Renderer[] { n0 }));
                    if (Nivel(1)) lods.Add(new LOD(0.012f, new Renderer[] { Nivel(1) }));
                }
                var usados = lods.SelectMany(x => x.renderers).ToArray();
                foreach (var r in rs) if (!usados.Contains(r)) UnityEngine.Object.DestroyImmediate(r.gameObject);
                var grupo = g.AddComponent<LODGroup>();
                grupo.fadeMode = LODFadeMode.CrossFade;
                grupo.animateCrossFading = true;
                grupo.SetLODs(lods.ToArray());
                grupo.RecalculateBounds();
                if (arvore)
                {
                    var c = g.AddComponent<CapsuleCollider>();
                    c.radius = Mathf.Max(0.12f, rec.raio);
                    c.height = Mathf.Max(2.5f, Mathf.Min(tam.y * 0.55f, 11));
                    c.center = new Vector3(0, c.height / 2 - 0.2f, 0);
                }
                else if (mato)
                {
                    var c = g.AddComponent<CapsuleCollider>();
                    c.isTrigger = true;
                    c.radius = Mathf.Clamp(Mathf.Min(tam.x, tam.z) * 0.32f, 0.2f, 0.7f);
                    c.height = Mathf.Clamp(tam.y * 0.9f, c.radius * 2, 2);
                    c.center = new Vector3(0, c.height / 2, 0);
                }
                else
                {
                    var c = g.AddComponent<MeshCollider>();
                    var fonte = (Nivel(1) ?? n0).GetComponent<MeshFilter>();
                    // o colisor fica na raiz: só serve se o modelo não tiver giro nem escala próprios
                    if (fonte.transform.localToWorldMatrix != Matrix4x4.identity) { UnityEngine.Object.DestroyImmediate(c); c = fonte.gameObject.AddComponent<MeshCollider>(); }
                    c.sharedMesh = fonte.sharedMesh;
                }
                l.Add(Salva(g, tam));
            }
            foreach (var e in Catalogo.Recursos.Keys) if (!l.Any(p => p.nome == e)) Aviso("Falta o modelo da planta " + e);
            return l.ToArray();
        }

        static Acervo.Par[] Pecas()
        {
            var l = new List<Acervo.Par>();
            foreach (var f in Fbx("Construcao"))
            {
                var g = Novo(f, out _);
                if (!g) continue;
                var rs = g.GetComponentsInChildren<MeshRenderer>();
                foreach (var r in rs) Veste(r, Nosso);
                var tam = Confere(g.name, g);
                bool obra = Catalogo.Itens.TryGetValue(g.name, out var it) && (it.tipo == Tipo.Construcao || it.tipo == Tipo.Movel);
                if (g.name == "escada")
                {
                    // rampa lisa por baixo dos degraus: sobe sem tropeçar
                    var rampa = new GameObject("Rampa");
                    rampa.transform.SetParent(g.transform, false);
                    float comp = Mathf.Sqrt(1.95f * 1.95f + 2.2f * 2.2f);
                    rampa.transform.localPosition = new Vector3(0, -1.1f, 0.96f);
                    rampa.transform.localRotation = Quaternion.LookRotation(new Vector3(0, -2.2f, 1.95f));
                    rampa.AddComponent<BoxCollider>().size = new Vector3(1.2f, 0.1f, comp);
                }
                else if (g.name == "fogueira") { var c = g.AddComponent<CapsuleCollider>(); c.radius = 0.5f; c.height = 0.9f; c.center = new Vector3(0, 0.3f, 0); }
                else if (obra) foreach (var r in rs) r.gameObject.AddComponent<MeshCollider>().sharedMesh = r.GetComponent<MeshFilter>().sharedMesh;
                l.Add(Salva(g, tam));
            }
            foreach (var i in Catalogo.Itens.Values) if ((i.tipo == Tipo.Construcao || i.tipo == Tipo.Movel || i.tipo == Tipo.Arma || i.tipo == Tipo.Ferramenta) && !l.Any(p => p.nome == i.modelo)) Aviso("Falta o modelo de " + i.nome);
            return l.ToArray();
        }

        static AnimationClip[] Clipes(string fbx) => AssetDatabase.LoadAllAssetsAtPath(fbx).OfType<AnimationClip>().Where(c => !c.name.StartsWith("__preview__")).ToArray();

        static Acervo.Par[] Bichos()
        {
            var l = new List<Acervo.Par>();
            foreach (var f in Fbx("Criaturas"))
            {
                var g = Novo(f, out _);
                if (!g) continue;
                foreach (var r in g.GetComponentsInChildren<Renderer>()) { string n = g.name; Veste(r, x => Nosso(x) ?? Nosso(n)); if (r is SkinnedMeshRenderer s) s.updateWhenOffscreen = true; }
                var tam = Confere(g.name, g);
                var p = Salva(g, tam);
                p.clipe = Clipes(f).FirstOrDefault(c => c.name.ToLower().Contains("walk"));
                l.Add(p);
            }
            foreach (var e in Especie.Todas) if (!l.Any(p => p.nome == e.id)) Aviso("Falta o modelo de " + e.nome);
            return l.ToArray();
        }

        static Acervo.Corpo Pessoa(string id)
        {
            string b = MOD + "Personagem/personagem_" + id, tx = MOD + "Personagem/Texturas/";
            var ficha = AssetDatabase.LoadAssetAtPath<TextAsset>(b + ".json");
            var g = Novo(b + ".fbx", out _);
            if (!g || !ficha) { if (!ficha) Aviso("Falta a ficha " + b + ".json"); return null; }
            var f = JsonUtility.FromJson<Ficha>(ficha.text);
            var peles = f.peles.Select(p => Mat(Path.GetFileNameWithoutExtension(p), lit, m =>
            {
                string pele = tx + Path.GetFileNameWithoutExtension(p);
                Lit(m, Tex(tx + p), Se(pele + "_n.jpg"), Color.white, 0.44f);
                Fino(m, Se(pele + "_m.png"), "pele", 40, 0.6f);
                m.SetMaterialType(MaterialId.LitSSS);
                HDMaterial.SetDiffusionProfile(m, perfilPele);
            })).ToArray();
            foreach (var r in g.GetComponentsInChildren<SkinnedMeshRenderer>(true))
            {
                r.gameObject.AddComponent<NomesDasPartes>().nomes = r.sharedMaterials.Select(m => m ? Limpo(m.name) : "").ToArray();
                Material mat;
                if (r.name == "corpo") mat = peles[0];
                else
                {
                    var p = Array.Find(f.pecas, x => x.nome == r.name);
                    if (p == null) { Aviso($"Peça sem ficha no personagem {id}: {r.name}"); continue; }
                    bool pelo = p.encaixe == "cabelo" || p.encaixe == "barba" || p.nome == "sobrancelha" || p.nome == "cilios";
                    mat = Mat("roupa_" + id + "_" + p.nome, lit, m =>
                    {
                        string base_ = tx + Path.GetFileNameWithoutExtension(p.cor);
                        Lit(m, Tex(tx + p.cor), string.IsNullOrEmpty(p.normal) ? Se(base_ + "_n.jpg") : Tex(tx + p.normal), Color.white, p.nome == "olhos" ? 0.92f : pelo ? 0.3f : p.nome.StartsWith("bota") ? 0.45f : 0.16f, 0, p.alfa, p.encaixe != "fixo" || p.alfa);
                        var t = Pano(p.nome);
                        Fino(m, pelo ? null : Se(base_ + "_m.png"), t.trama, t.vezes, t.forca);
                    });
                }
                r.sharedMaterials = Enumerable.Repeat(mat, r.sharedMaterials.Length).ToArray();
                // a caixa da pose de descanso não cobre braços erguidos; folga evita que a roupa suma na borda da tela
                var lb = r.localBounds; lb.Expand(1.2f); r.localBounds = lb;
            }
            var a = g.GetComponentInChildren<Animator>();
            if (!a) a = g.transform.GetChild(0).gameObject.AddComponent<Animator>();
            a.runtimeAnimatorController = null;
            float alt = Caixa(g.transform.GetComponentsInChildren<SkinnedMeshRenderer>(true).First(r => r.name == "corpo").gameObject).size.y;
            if (alt < 1.4f || alt > 4.2f) Aviso($"Personagem {id} com altura estranha: {alt:0.00} m");
            g.name = "personagem_" + id;
            var par = Salva(g, Vector3.one);
            var clipes = Clipes(b + ".fbx");
            foreach (var c in f.clipes) if (!clipes.Any(x => x.name == c.nome)) Aviso($"Falta a animação {c.nome} no personagem {id}");
            return new Acervo.Corpo { id = id, prefab = par.prefab, clipes = clipes, ficha = ficha, peles = peles };
        }

        // ---------- terreno ----------
        static void Chao(Acervo a)
        {
            // o lado da textura divide 128 m, senão aparece uma emenda reta entre os ladrilhos
            var defs = new (string n, float lado, float liso)[] { ("chao_folhas", 3.2f, 0.12f), ("chao_capim", 128f / 43, 0.1f), ("chao_lama", 128f / 38, 0.42f), ("chao_areia", 128f / 28, 0.12f), ("chao_rocha", 4f, 0.2f), ("chao_laterita", 128f / 34, 0.2f) };
            a.chao = defs.Select(d =>
            {
                var t = Asset(G + "Terreno/" + d.n + ".terrainlayer", () => new TerrainLayer());
                t.diffuseTexture = Tex(d.n + "_d.jpg");
                t.normalMapTexture = Tex(d.n + "_n.jpg");
                t.tileSize = Vector2.one * d.lado;
                t.smoothness = d.liso;
                t.metallic = 0;
                t.normalScale = 1.1f;
                if (d.n == "chao_laterita") t.diffuseRemapMax = new Vector4(1.35f, 0.82f, 0.62f, 1); // barro avermelhado
                EditorUtility.SetDirty(t);
                return t;
            }).ToArray();
            var sh = Shader.Find("HDRP/TerrainLit");
            a.terreno = Asset(G + "Terreno/terreno.mat", () => new Material(sh));
            a.terreno.shader = sh;
            a.terreno.enableInstancing = true;
            a.terreno.SetFloat("_EnableInstancedPerPixelNormal", 1);
            HDMaterial.ValidateMaterial(a.terreno);
            // seis camadas de chão: passa das quatro que o TerrainLit usa por padrão
            a.terreno.EnableKeyword("_TERRAIN_8_LAYERS");
            a.terreno.EnableKeyword("_NORMALMAP");
            a.terreno.EnableKeyword("_TERRAIN_INSTANCED_PERPIXEL_NORMAL");
            EditorUtility.SetDirty(a.terreno);
        }

        // ---------- efeitos ----------
        static void Efeitos(Acervo a)
        {
            string p = G + "particula.png";
            if (!File.Exists(p))
            {
                const int N = 64;
                var t = new Texture2D(N, N, TextureFormat.RGBA32, false);
                for (int y = 0; y < N; y++)
                    for (int x = 0; x < N; x++)
                    {
                        float d = new Vector2(x - 31.5f, y - 31.5f).magnitude / 31.5f, v = Mathf.SmoothStep(1, 0, d);
                        t.SetPixel(x, y, new Color(1, 1, 1, v * v));
                    }
                File.WriteAllBytes(p, t.EncodeToPNG());
                UnityEngine.Object.DestroyImmediate(t);
                AssetDatabase.ImportAsset(p);
            }
            var tx = AssetDatabase.LoadAssetAtPath<Texture2D>(p);
            void Trans(Material m, Color c, bool soma)
            {
                HDMaterial.SetSurfaceType(m, true);
                m.SetFloat("_BlendMode", soma ? 1 : 0);
                m.SetColor("_UnlitColor", c);
                m.SetFloat("_TransparentSortPriority", 0);
            }
            a.fogo = Mat("fx_fogo", unlit, m => { Trans(m, new Color(3.2f, 1.15f, 0.25f, 0.75f), true); m.SetTexture("_UnlitColorMap", tx); });
            a.fumaca = Mat("fx_fumaca", unlit, m => { Trans(m, new Color(0.10f, 0.10f, 0.10f, 0.13f), false); m.SetTexture("_UnlitColorMap", tx); });
            a.fantasma = Mat("fx_fantasma", unlit, m => Trans(m, new Color(0.35f, 0.9f, 0.45f, 0.32f), false));
            a.proibido = Mat("fx_proibido", unlit, m => Trans(m, new Color(0.95f, 0.22f, 0.15f, 0.32f), false));
            a.lasca = Mat("fx_lasca", lit, m => Lit(m, null, null, Color.white, 0.1f));
        }

        // ---------- cena ----------
        static VolumeProfile PerfilDoCeu()
        {
            string c = G + "Ceu.asset";
            AssetDatabase.DeleteAsset(c);
            var p = ScriptableObject.CreateInstance<VolumeProfile>();
            AssetDatabase.CreateAsset(p, c);
            T Poe<T>() where T : VolumeComponent { var v = p.Add<T>(false); v.name = typeof(T).Name; AssetDatabase.AddObjectToAsset(v, p); return v; }
            void S<T>(VolumeParameter<T> x, T v) => x.Override(v);
            var amb = Poe<VisualEnvironment>(); S(amb.skyType, (int)SkyType.PhysicallyBased); S(amb.skyAmbientMode, SkyAmbientMode.Dynamic); S(amb.windSpeed, 18f);
            var ceu = Poe<PhysicallyBasedSky>(); S(ceu.aerosolDensity, 0.018f); S(ceu.groundTint, new Color(0.07f, 0.11f, 0.05f));
            var nuv = Poe<VolumetricClouds>(); S(nuv.enable, true); nuv.cloudPreset = VolumetricClouds.CloudPresets.Cloudy;
            var neb = Poe<Fog>(); S(neb.enabled, true); S(neb.meanFreePath, 300f); S(neb.baseHeight, 2f); S(neb.maximumHeight, 55f); S(neb.enableVolumetricFog, true); S(neb.depthExtent, 110f); S(neb.anisotropy, 0.55f); S(neb.albedo, new Color(0.93f, 0.97f, 0.94f)); S(neb.maxFogDistance, 2500f);
            var exp = Poe<Exposure>(); S(exp.mode, ExposureMode.AutomaticHistogram); S(exp.limitMin, 1.2f); S(exp.limitMax, 13.5f); S(exp.compensation, 0.35f); S(exp.histogramPercentages, new Vector2(35, 88));
            var som = Poe<HDShadowSettings>(); S(som.maxShadowDistance, 170f); S(som.cascadeShadowSplitCount, 4);
            var con = Poe<ContactShadows>(); S(con.enable, true); S(con.length, 0.12f); S(con.maxDistance, 45f);
            var oc = Poe<ScreenSpaceAmbientOcclusion>(); S(oc.intensity, 0.9f); S(oc.radius, 1.6f);
            var gi = Poe<GlobalIllumination>(); S(gi.enable, true);
            var ssr = Poe<ScreenSpaceReflection>(); S(ssr.enabled, true);
            var ag = Poe<WaterRendering>(); S(ag.enable, true);
            var tom = Poe<Tonemapping>(); S(tom.mode, TonemappingMode.ACES);
            var br = Poe<Bloom>(); S(br.intensity, 0.16f); S(br.scatter, 0.65f);
            var cor = Poe<ColorAdjustments>(); S(cor.contrast, 6f); S(cor.saturation, -4f);
            var bal = Poe<WhiteBalance>(); S(bal.temperature, 5f);
            var per = Poe<DiffusionProfileList>(); per.diffusionProfiles.Override(new[] { perfilFolha, perfilPele });
            EditorUtility.SetDirty(p);
            return p;
        }

        static void Cena(Acervo a)
        {
            if (File.Exists(CENA) && !Application.isBatchMode && !EditorUtility.DisplayDialog("Amazon Survival", "A cena já existe. Refazer também a cena?\n\nSe você mexeu na luz ou na câmera à mão, escolha Manter.", "Refazer", "Manter"))
            {
                EditorSceneManager.OpenScene(CENA);
                return;
            }
            var cena = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var raiz = new GameObject("Jogo");
            var jogo = raiz.AddComponent<Jogo>();
            jogo.acervo = a;

            var cam = new GameObject("Camera") { tag = "MainCamera" }.AddComponent<Camera>();
            cam.nearClipPlane = 0.08f; cam.farClipPlane = 2600; cam.fieldOfView = 61;
            cam.gameObject.AddComponent<AudioListener>();
            var hc = cam.gameObject.AddComponent<HDAdditionalCameraData>();
            hc.antialiasing = HDAdditionalCameraData.AntialiasingMode.TemporalAntialiasing;
            hc.TAAQuality = HDAdditionalCameraData.TAAQualityLevel.High;
            hc.dithering = true; hc.stopNaNs = true;
            jogo.cam = cam;

            var ceu = new GameObject("Ceu").AddComponent<Ceu>();
            jogo.ceu = ceu;
            Light Astro(string n, float lux, Color c, float diametro)
            {
                var l = new GameObject(n).AddComponent<Light>();
                l.transform.SetParent(ceu.transform, false);
                l.type = LightType.Directional; l.color = c; l.shadows = LightShadows.Soft; l.useColorTemperature = n == "Sol"; l.colorTemperature = 5600;
                var h = l.gameObject.AddComponent<HDAdditionalLightData>();
                l.lightUnit = LightUnit.Lux; l.intensity = lux;
                h.angularDiameter = diametro; h.interactsWithSky = true; h.volumetricDimmer = n == "Sol" ? 1 : 0.6f;
                h.SetShadowResolutionOverride(false); h.SetShadowResolutionLevel(2);
                h.useContactShadow.useOverride = true; h.useContactShadow.@override = true;
                return l;
            }
            ceu.sol = Astro("Sol", 95000, Color.white, 0.6f);
            ceu.lua = Astro("Lua", 1.4f, new Color(0.62f, 0.74f, 1f), 0.9f);
            ceu.sol.transform.rotation = Quaternion.Euler(48, -60, 0);
            ceu.lua.enabled = false;
            RenderSettings.sun = ceu.sol;

            var vol = new GameObject("Volume").AddComponent<Volume>();
            vol.transform.SetParent(ceu.transform, false);
            vol.isGlobal = true;
            vol.sharedProfile = PerfilDoCeu();
            ceu.volume = vol;

            var ag = new GameObject("Agua").AddComponent<WaterSurface>();
            ag.surfaceType = WaterSurfaceType.River;
            ag.geometryType = WaterGeometryType.Infinite;
            ag.repetitionSize = 60; ag.largeWindSpeed = 9; ag.largeChaos = 0.9f; ag.largeBand0Multiplier = 0.35f;
            ag.ripples = true; ag.ripplesWindSpeed = 6; ag.ripplesChaos = 0.85f;
            ag.startSmoothness = 0.96f; ag.endSmoothness = 0.9f;
            ag.maxRefractionDistance = 0.6f; ag.absorptionDistance = 1.5f;
            ag.caustics = true; ag.causticsIntensity = 0.35f; ag.virtualPlaneDistance = 3;
            ag.underWater = true; ag.volumeDepth = 14; ag.volumeHeight = 0.5f;
            ceu.agua = ag;

            var ps = Asset(G + "Painel.asset", ScriptableObject.CreateInstance<PanelSettings>);
            ps.themeStyleSheet = AssetDatabase.LoadAssetAtPath<ThemeStyleSheet>(R + "Interface/tema.tss");
            if (!ps.themeStyleSheet) Aviso("O tema da interface não importou.");
            ps.scaleMode = PanelScaleMode.ScaleWithScreenSize;
            ps.referenceResolution = new Vector2Int(1920, 1080);
            ps.match = 0.5f;
            EditorUtility.SetDirty(ps);
            var ui = raiz.AddComponent<UIDocument>();
            ui.panelSettings = ps;
            jogo.documento = ui;

            // no navegador de cena, algo para ver mesmo fora do Play
            EditorSceneManager.SaveScene(cena, CENA);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(CENA, true) };
        }

        [MenuItem("Amazon Survival/Apagar jogo salvo", priority = 20)]
        static void ApagaSalvo()
        {
            string p = Path.Combine(Application.persistentDataPath, "jogo.json");
            if (!File.Exists(p)) { EditorUtility.DisplayDialog("Amazon Survival", "Não há jogo salvo.", "Ok"); return; }
            if (!EditorUtility.DisplayDialog("Amazon Survival", "Apagar o jogo salvo? Não dá para desfazer.", "Apagar", "Cancelar")) return;
            File.Delete(p);
            if (File.Exists(p + ".anterior")) File.Delete(p + ".anterior");
        }

        [MenuItem("Amazon Survival/Abrir a cena do jogo", priority = 1)]
        static void AbreCena() { if (File.Exists(CENA)) EditorSceneManager.OpenScene(CENA); else Monta(); }
    }
}
