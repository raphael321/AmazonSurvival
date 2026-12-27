using System;
using System.Collections;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.LowLevel;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;
using UnityEngine.UIElements;
using BotaoDoRato = UnityEngine.InputSystem.LowLevel.MouseButton;

namespace AmazonSurvival.EditorTools
{
    /// <summary>
    /// Joga o jogo dentro do editor a mando de tools/controle.js: Play, cliques, teclas, fotos, FPS, sons e erros do Console.
    /// Só acorda com "Unity.exe -projectPath unity -controle 7708" e não vai para o jogo final.
    /// O jogo salvo de quem joga é guardado antes do Play e devolvido no fim.
    /// </summary>
    [InitializeOnLoad]
    static class Controle
    {
        const string CENA = "Assets/AmazonSurvival/Jogo.unity";

        // JsonUtility só lê e escreve campos simples: um tipo único para todos os pedidos e outro para as respostas
        [Serializable] sealed class Pedido
        {
            public string cmd, texto, nome, classe, teclas, botao, arquivo, item;
            public int indice, largura, altura, n = 1;
            public float segundos, dx, dy, x, z, hora;
        }
        [Serializable] sealed class Resposta
        {
            public bool ok = true, jogando, compilando, falhou, aberta, mudo;
            public string erro, fase, lugar, coberto;
            public float x, y, z, hora, vida, fps, p95ms, piorMs, picoSom, volumeMedio, milTriangulos;
            public string[] perfil;
            public int quadros, largura, altura, vsync, desenhos, lotes, trocas;
            public List<string> logs = new List<string>(), botoes = new List<string>(), sons = new List<string>();
        }
        sealed class Chamada { public string linha; public Action<string> responde; }

        static readonly ConcurrentQueue<Chamada> chamadas = new ConcurrentQueue<Chamada>();
        static readonly List<string> logs = new List<string>();
        static readonly Stack<IEnumerator> pilha = new Stack<IEnumerator>();
        static TcpListener porta;
        static Chamada atual;
        static Resposta r;
        static double acorda;
        static Action depois;
        static Keyboard teclado;
        static Mouse rato;

        static Controle()
        {
            var args = Environment.GetCommandLineArgs();
            int i = Array.IndexOf(args, "-controle");
            if (i < 0 || i + 1 >= args.Length || Application.isBatchMode || AssetDatabase.IsAssetImportWorkerProcess()) return;
            // quem está no controle não consegue responder à pergunta "montar agora?"
            SessionState.SetBool("amazon.perguntou", true);
            porta = new TcpListener(IPAddress.Loopback, int.Parse(args[i + 1]));
            porta.Server.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.ReuseAddress, true);
            porta.Start();
            new Thread(Escuta) { IsBackground = true }.Start(porta);
            AssemblyReloadEvents.beforeAssemblyReload += () => porta.Stop();
            EditorApplication.quitting += () => porta.Stop();
            Application.logMessageReceived += (texto, onde, tipo) => { if (tipo != LogType.Log) logs.Add(tipo + ": " + texto + "\n" + onde); };
            EditorApplication.playModeStateChanged += m => { if (m == PlayModeStateChange.EnteredEditMode) DevolveSalvo(); };
            EditorApplication.update += Quadro;
            // o editor pode ter fechado no meio de um teste
            if (!EditorApplication.isPlayingOrWillChangePlaymode) DevolveSalvo();
        }

        // ---------- rede ----------
        static void Escuta(object o)
        {
            try
            {
                while (true)
                {
                    var c = ((TcpListener)o).AcceptTcpClient();
                    new Thread(() => Atende(c)) { IsBackground = true }.Start();
                }
            }
            catch (SocketException) { }
            catch (ObjectDisposedException) { }
        }
        static void Atende(TcpClient c)
        {
            try
            {
                using (c)
                using (var le = new StreamReader(c.GetStream(), new UTF8Encoding(false)))
                using (var escreve = new StreamWriter(c.GetStream(), new UTF8Encoding(false)) { AutoFlush = true })
                {
                    string l;
                    while ((l = le.ReadLine()) != null)
                        chamadas.Enqueue(new Chamada { linha = l, responde = s => { try { escreve.WriteLine(s); } catch (IOException) { } catch (ObjectDisposedException) { } } });
                }
            }
            catch (IOException) { }
        }

        // ---------- um pedido por vez, na linha principal ----------
        static void Quadro()
        {
            // com a janela atrás de outras o editor quase para
            if (EditorApplication.isPlaying) EditorApplication.QueuePlayerLoopUpdate();
            if (depois != null && pilha.Count == 0) { var d = depois; depois = null; d(); return; }
            if (pilha.Count == 0)
            {
                if (!chamadas.TryDequeue(out atual)) return;
                r = new Resposta();
                acorda = 0;
                try { pilha.Push(Faz(JsonUtility.FromJson<Pedido>(atual.linha))); }
                catch (Exception e) { Termina(e); return; }
            }
            if (EditorApplication.timeSinceStartup < acorda) return;
            try
            {
                var passo = pilha.Peek();
                if (!passo.MoveNext()) { pilha.Pop(); if (pilha.Count == 0) Termina(null); }
                else if (passo.Current is IEnumerator dentro) pilha.Push(dentro);
                else if (passo.Current is float s) acorda = EditorApplication.timeSinceStartup + s;
            }
            catch (Exception e) { Termina(e); }
        }
        static void Termina(Exception e)
        {
            if (e != null) { r.ok = false; r.erro = e.ToString(); }
            pilha.Clear();
            atual.responde(JsonUtility.ToJson(r));
        }

        /// <summary>Liga ou desliga um recurso do HDRP só na câmera do Play (nomes de FrameSettingsField, como SSAO e Volumetrics). Serve para medir quanto cada um pesa.</summary>
        static void Recurso(string nome, bool liga)
        {
            if (!Enum.TryParse(nome, true, out FrameSettingsField campo)) throw new Exception("Recurso desconhecido: " + nome);
            var c = Camera.main.GetComponent<HDAdditionalCameraData>();
            c.customRenderingSettings = true;
            c.renderingPathCustomFrameSettingsOverrideMask.mask[(uint)campo] = true;
            c.renderingPathCustomFrameSettings.SetEnabled(campo, liga);
        }

        static IEnumerator Faz(Pedido p)
        {
            switch (p.cmd)
            {
                case "estado": Situacao(); yield break;
                case "play":
                    if (EditorApplication.isPlaying) yield break;
                    if (!File.Exists(CENA)) throw new Exception("Falta a cena. Rode antes o Montador.Monta em modo batch.");
                    for (int i = 0; i < EditorSceneManager.sceneCount; i++)
                        if (EditorSceneManager.GetSceneAt(i).isDirty) throw new Exception("Há uma cena com mudanças não salvas.");
                    if (EditorSceneManager.GetActiveScene().path != CENA) EditorSceneManager.OpenScene(CENA);
                    GuardaSalvo();
                    depois = EditorApplication.EnterPlaymode;
                    yield break;
                case "para":
                    EditorApplication.isPlaying = false;
                    while (EditorApplication.isPlaying) yield return null;
                    yield break;
                case "atualiza": depois = AssetDatabase.Refresh; yield break;
                case "fecha":
                    if (EditorApplication.isPlaying) throw new Exception("Mande \"para\" antes, para devolver o jogo salvo.");
                    depois = () => EditorApplication.Exit(0);
                    yield break;
                case "logs": r.logs.AddRange(logs); logs.Clear(); yield break;
            }

            if (!EditorApplication.isPlaying || !Jogo.I) throw new Exception("O jogo não está em Play.");
            Application.runInBackground = true;
            var j = Jogo.I;
            switch (p.cmd)
            {
                case "tamanho":
                    PlayModeWindow.SetCustomRenderingResolution((uint)p.largura, (uint)p.altura, "Controle " + p.largura + "x" + p.altura);
                    yield return 1f;
                    Situacao();
                    break;
                case "espera": yield return Mathf.Max(0.05f, p.segundos); break;
                case "clica": yield return Clica(p); break;
                case "tecla": yield return Tecla(p); break;
                case "rato": yield return Rato(p); break;
                case "foto": yield return Foto(p.arquivo); Situacao(); break;
                case "fps": yield return Fps(Mathf.Max(1, p.segundos)); break;
                case "sons": yield return Sons(Mathf.Max(0.5f, p.segundos)); break;
                case "estudio": Estudio(p); yield return 0.6f; break;
                case "perfil": yield return Perfil(Mathf.Clamp(p.segundos, 1, 5)); break;
                case "liga": case "desliga": Recurso(p.texto, p.cmd == "liga"); yield return 0.5f; break;
                case "hora": j.relogio.hora = Mathf.Repeat(p.hora, 24); break;
                case "da":
                    if (!Catalogo.Itens.ContainsKey(p.item)) throw new Exception("Item desconhecido: " + p.item);
                    j.Recebe(p.item, p.n);
                    break;
                case "vai":
                    // passa pela tela de carregar: sem o terreno pronto o jogador cairia
                    j.jogador.Teleporta(new Vector3(p.x, j.mundo.Altura(p.x, p.z) + 0.1f, p.z));
                    j.Comeca(false, null);
                    for (double fim = EditorApplication.timeSinceStartup + 40; j.fase == Fase.Carregando;)
                    {
                        if (EditorApplication.timeSinceStartup > fim) throw new Exception("O lugar não carregou em 40 s.");
                        yield return null;
                    }
                    Situacao();
                    break;
                default: throw new Exception("Comando desconhecido: " + p.cmd);
            }
        }

        static void Situacao()
        {
            r.jogando = EditorApplication.isPlaying;
            r.compilando = EditorApplication.isCompiling || EditorApplication.isUpdating;
            r.falhou = EditorUtility.scriptCompilationFailed;
            var j = Jogo.I;
            if (!r.jogando || !j || !j.jogador || !j.ui) return;
            r.fase = j.fase.ToString();
            r.aberta = j.ui.Aberta;
            var p = j.jogador.transform.position;
            r.x = p.x; r.y = p.y; r.z = p.z;
            r.lugar = j.mundo.AmbienteEm(p.x, p.z).ToString();
            r.hora = j.relogio.hora;
            r.vida = j.vitais.vida;
            r.largura = Screen.width; r.altura = Screen.height;
            r.vsync = QualitySettings.vSyncCount;
            r.botoes.AddRange(Todos(Raiz).OfType<Button>().Where(Visivel).Select(b => b.text));
        }

        // ---------- jogo salvo ----------
        static readonly string[] SALVOS = { "jogo.json", "jogo.json.anterior" };
        static string Cofre => Path.Combine(Application.persistentDataPath, "guardado-pelo-controle");

        static void GuardaSalvo()
        {
            if (Directory.Exists(Cofre)) return; // já guardado: não troca o de verdade por um de teste
            Directory.CreateDirectory(Cofre);
            Move(Application.persistentDataPath, Cofre);
        }
        static void DevolveSalvo()
        {
            if (!Directory.Exists(Cofre)) return;
            // o que o teste salvou sai do caminho, sem apagar
            string teste = Path.Combine(Path.GetTempPath(), "amazon-teste-" + DateTime.Now.ToString("yyyyMMdd-HHmmss-fff"));
            Directory.CreateDirectory(teste);
            Move(Application.persistentDataPath, teste);
            Move(Cofre, Application.persistentDataPath);
            Directory.Delete(Cofre); // só apaga vazia
        }
        static void Move(string de, string para)
        {
            foreach (var n in SALVOS) if (File.Exists(Path.Combine(de, n))) File.Move(Path.Combine(de, n), Path.Combine(para, n));
        }

        // ---------- mãos ----------
        static void Liga()
        {
            if (teclado != null && teclado.added) return;
            // sem isto as teclas se perdem quando a janela do jogo não está na frente
            InputSystem.settings.backgroundBehavior = InputSettings.BackgroundBehavior.IgnoreFocus;
            InputSystem.settings.editorInputBehaviorInPlayMode = InputSettings.EditorInputBehaviorInPlayMode.AllDeviceInputAlwaysGoesToGameView;
            teclado = InputSystem.AddDevice<Keyboard>("TecladoDoControle");
            rato = InputSystem.AddDevice<Mouse>("RatoDoControle");
        }

        /// <summary>Segura as teclas pelo tempo pedido. "W+LeftShift" segura as duas.</summary>
        static IEnumerator Tecla(Pedido p)
        {
            Liga();
            var k = p.teclas.Split('+').Select(t => (Key)Enum.Parse(typeof(Key), t.Trim(), true)).ToArray();
            teclado.MakeCurrent();
            InputSystem.QueueStateEvent(teclado, new KeyboardState(k));
            yield return Quadros(2);
            for (double fim = EditorApplication.timeSinceStartup + p.segundos; EditorApplication.timeSinceStartup < fim;) { teclado.MakeCurrent(); yield return null; }
            InputSystem.QueueStateEvent(teclado, new KeyboardState());
            yield return Quadros(3);
        }

        /// <summary>Vira a câmera (dx, dy, somados ao longo do tempo) e, se pedido, segura um botão: esquerdo ou direito.</summary>
        static IEnumerator Rato(Pedido p)
        {
            Liga();
            MouseState Estado(Vector2 d)
            {
                var m = new MouseState { delta = d };
                if (p.botao == "esquerdo") m = m.WithButton(BotaoDoRato.Left);
                if (p.botao == "direito") m = m.WithButton(BotaoDoRato.Right);
                return m;
            }
            float dura = Mathf.Max(0.1f, p.segundos), feito = 0;
            double inicio = EditorApplication.timeSinceStartup;
            int quadro = -1;
            while (feito < 1)
            {
                if (Time.frameCount != quadro)
                {
                    quadro = Time.frameCount;
                    float agora = Mathf.Clamp01((float)(EditorApplication.timeSinceStartup - inicio) / dura);
                    rato.MakeCurrent();
                    InputSystem.QueueStateEvent(rato, Estado(new Vector2(p.dx, p.dy) * (agora - feito)));
                    feito = agora;
                }
                yield return null;
            }
            yield return Quadros(1);
            InputSystem.QueueStateEvent(rato, new MouseState());
            yield return Quadros(3);
        }

        static IEnumerator Quadros(int n) { for (int fim = Time.frameCount + n; Time.frameCount < fim;) yield return null; }

        /// <summary>Clique de verdade na interface; avisa se havia algo por cima.</summary>
        static IEnumerator Clica(Pedido p)
        {
            var e = Acha(p);
            if (e == null) throw new Exception("Não achei onde clicar: " + p.texto + p.nome + p.classe);
            for (var s = e.hierarchy.parent; s != null; s = s.hierarchy.parent) if (s is ScrollView v) { v.ScrollTo(e); yield return Quadros(2); }
            var em = e.worldBound.center;
            var topo = Raiz.panel.Pick(em);
            if (topo == null || topo != e && !e.Contains(topo)) r.coberto = Nome(e) + " está embaixo de " + Nome(topo);
            int b = p.botao == "direito" ? 1 : 0;
            Event Ev(EventType t) => new Event { type = t, button = b, clickCount = 1, mousePosition = em };
            using (var m = PointerMoveEvent.GetPooled(Ev(EventType.MouseMove))) Raiz.panel.visualTree.SendEvent(m);
            yield return null;
            using (var m = PointerDownEvent.GetPooled(Ev(EventType.MouseDown))) Raiz.panel.visualTree.SendEvent(m);
            yield return null;
            using (var m = PointerUpEvent.GetPooled(Ev(EventType.MouseUp))) Raiz.panel.visualTree.SendEvent(m);
            yield return 0.4f;
        }

        static VisualElement Raiz => Jogo.I.documento.rootVisualElement;
        static VisualElement Acha(Pedido p) => Todos(Raiz).Where(e => Visivel(e)
            && (string.IsNullOrEmpty(p.nome) || e.name == p.nome)
            && (string.IsNullOrEmpty(p.classe) || e.ClassListContains(p.classe))
            && (string.IsNullOrEmpty(p.texto) || e is TextElement t && t.text == p.texto)).Skip(p.indice).FirstOrDefault();
        static IEnumerable<VisualElement> Todos(VisualElement e)
        {
            yield return e;
            for (int i = 0; i < e.hierarchy.childCount; i++) foreach (var f in Todos(e.hierarchy[i])) yield return f;
        }
        static bool Visivel(VisualElement e)
        {
            for (; e != null; e = e.hierarchy.parent) if (e.resolvedStyle.display == DisplayStyle.None || e.resolvedStyle.visibility == Visibility.Hidden) return false;
            return true;
        }
        static string Nome(VisualElement e) => e == null ? "nada" : e.GetType().Name + string.Concat(e.GetClasses().Select(c => "." + c)) + (e is TextElement t ? " \"" + t.text + "\"" : "");

        // ---------- olhos e ouvidos ----------
        static IEnumerator Foto(string arquivo)
        {
            arquivo = Path.GetFullPath(arquivo);
            Directory.CreateDirectory(Path.GetDirectoryName(arquivo));
            if (File.Exists(arquivo)) throw new Exception("A foto já existe: " + arquivo);
            // pega a tela já com a interface; o arquivo só aparece alguns quadros depois
            ScreenCapture.CaptureScreenshot(arquivo);
            for (double fim = EditorApplication.timeSinceStartup + 15; !File.Exists(arquivo) || new FileInfo(arquivo).Length == 0;)
            {
                if (EditorApplication.timeSinceStartup > fim) throw new Exception("A foto não saiu. A janela Game está aberta?");
                yield return null;
            }
            yield return 0.2f;
        }

        // ---------- estúdio: a câmera gira em volta de quem se quer ver ----------
        static Transform modelo;
        static float anguloEstudio, alturaEstudio, distEstudio;
        /// <summary>texto: "pessoa", a espécie de um animal (nasce ali perto) ou vazio para voltar à câmera do jogo.
        /// dx: ângulo em volta (0 = de frente, 90 = de lado), dy: altura do alvo em metros, z: distância. n = 0 mantém o animal que já nasceu.</summary>
        static void Estudio(Pedido p)
        {
            var j = Jogo.I;
            RenderPipelineManager.beginContextRendering -= Aponta;
            if (string.IsNullOrEmpty(p.texto)) { modelo = null; return; }
            var dono = j.jogador.transform;
            if (p.texto == "pessoa") modelo = dono;
            else if (p.n > 0 || !modelo || modelo == dono)
            {
                var o = dono.position + dono.right * 3 + dono.forward * 2;
                j.vegetacao.Abre(o, 7);
                o.y = j.mundo.Altura(o.x, o.z);
                if (p.texto == "peixe") { var f = Peixe.Cria(o + Vector3.up * 0.7f, j.fauna.transform); if (f) { f.enabled = false; modelo = f.transform; } }
                else
                {
                    var e = Especie.Por(p.texto) ?? throw new Exception("Espécie desconhecida: " + p.texto);
                    var c = Criatura.Cria(e, o, j.fauna.transform) ?? throw new Exception("Sem modelo: " + p.texto);
                    j.fauna.todas.Add(c);
                    modelo = c.transform;
                }
            }
            if (p.texto == "pessoa") j.vegetacao.Abre(dono.position, 6);
            anguloEstudio = p.dx; alturaEstudio = p.dy; distEstudio = p.z > 0 ? p.z : 2.6f;
            RenderPipelineManager.beginContextRendering += Aponta;
        }
        // depois da câmera do jogo e logo antes de desenhar: acompanha quem anda
        static void Aponta(ScriptableRenderContext _, List<Camera> __)
        {
            if (!modelo || !Jogo.I) { RenderPipelineManager.beginContextRendering -= Aponta; return; }
            var alvo = modelo.position + Vector3.up * alturaEstudio;
            var o = alvo + Quaternion.Euler(-6, modelo.eulerAngles.y + anguloEstudio, 0) * Vector3.forward * distEstudio;
            o.y = Mathf.Max(o.y, Jogo.I.mundo.Altura(o.x, o.z) + 0.15f);
            Jogo.I.cam.transform.SetPositionAndRotation(o, Quaternion.LookRotation(alvo - o));
            Jogo.I.cam.fieldOfView = 40;
        }

        /// <summary>O que mais gasta tempo por quadro (ms próprios, em média) na linha principal e na de desenho, e no pior quadro.</summary>
        static IEnumerator Perfil(float segundos)
        {
            UnityEditorInternal.ProfilerDriver.ClearAllFrames();
            UnityEditorInternal.ProfilerDriver.profileEditor = false;
            UnityEngine.Profiling.Profiler.enabled = true;
            UnityEditorInternal.ProfilerDriver.enabled = true;
            yield return segundos;
            UnityEditorInternal.ProfilerDriver.enabled = false;
            UnityEngine.Profiling.Profiler.enabled = false;
            yield return 0.3f;
            int de = Mathf.Max(UnityEditorInternal.ProfilerDriver.firstFrameIndex, UnityEditorInternal.ProfilerDriver.lastFrameIndex - 60), ate = UnityEditorInternal.ProfilerDriver.lastFrameIndex;
            var saida = new List<string>();
            int pior = de; float piorMs = 0;
            var filhos = new List<int>();
            void Soma(int quadro, int linha, Dictionary<string, float> d)
            {
                using var v = UnityEditorInternal.ProfilerDriver.GetHierarchyFrameDataView(quadro, linha, UnityEditor.Profiling.HierarchyFrameDataView.ViewModes.MergeSamplesWithTheSameName, UnityEditor.Profiling.HierarchyFrameDataView.columnSelfTime, false);
                if (!v.valid) return;
                if (linha == 0 && v.frameTimeMs > piorMs) { piorMs = v.frameTimeMs; pior = quadro; }
                var pilha = new Stack<int>();
                pilha.Push(v.GetRootItemID());
                while (pilha.Count > 0)
                {
                    int id = pilha.Pop();
                    string nome = v.GetItemName(id);
                    d.TryGetValue(nome, out float x);
                    d[nome] = x + v.GetItemColumnDataAsFloat(id, UnityEditor.Profiling.HierarchyFrameDataView.columnSelfTime);
                    filhos.Clear();
                    v.GetItemChildren(id, filhos);
                    foreach (var f in filhos) pilha.Push(f);
                }
            }
            void Mostra(string titulo, int linha, int a, int b)
            {
                var d = new Dictionary<string, float>();
                for (int q = a; q <= b; q++) Soma(q, linha, d);
                saida.Add($"== {titulo}: {d.Values.Sum() / (b - a + 1):0.0} ms");
                foreach (var kv in d.OrderByDescending(x => x.Value).Take(22)) saida.Add($"{kv.Value / (b - a + 1):0.00} {kv.Key}");
            }
            int desenho = -1;
            for (int i = 1; i < 40 && desenho < 0; i++)
            {
                using var v = UnityEditorInternal.ProfilerDriver.GetRawFrameDataView(ate, i);
                if (v.valid && v.threadName == "Render Thread") desenho = i;
            }
            Mostra($"principal, {ate - de + 1} quadros", 0, de, ate);
            if (desenho > 0) Mostra("desenho", desenho, de, ate);
            Mostra($"pior quadro ({piorMs:0} ms), principal", 0, pior, pior);
            r.perfil = saida.ToArray();
        }

        static IEnumerator Fps(float segundos)
        {
            var q = new List<float>();
            int ultimo = Time.frameCount;
            for (double fim = EditorApplication.timeSinceStartup + segundos; EditorApplication.timeSinceStartup < fim;)
            {
                if (Time.frameCount != ultimo) { ultimo = Time.frameCount; q.Add(Time.unscaledDeltaTime * 1000); }
                yield return null;
            }
            if (q.Count == 0) throw new Exception("Nenhum quadro passou.");
            r.desenhos = UnityStats.drawCalls; r.lotes = UnityStats.batches; r.trocas = UnityStats.setPassCalls;
            r.milTriangulos = UnityStats.triangles / 1000f;
            q.Sort();
            r.quadros = q.Count;
            r.fps = q.Count / q.Sum() * 1000;
            r.p95ms = q[(int)(q.Count * 0.95f)];
            r.piorMs = q[q.Count - 1];
            Situacao();
        }

        /// <summary>O que está tocando e o que chega de fato à saída: "tocando" com pico zero é som que ninguém ouve.</summary>
        static IEnumerator Sons(float segundos)
        {
            var vistos = new SortedSet<string>();
            var onda = new float[1024];
            double soma = 0; int n = 0;
            for (double fim = EditorApplication.timeSinceStartup + segundos; EditorApplication.timeSinceStartup < fim;)
            {
                foreach (var a in UnityEngine.Object.FindObjectsByType<AudioSource>(FindObjectsSortMode.None))
                    if (a.isPlaying && a.clip && a.volume > 0.001f) vistos.Add(a.clip.name);
                AudioListener.GetOutputData(onda, 0);
                foreach (var v in onda) { r.picoSom = Mathf.Max(r.picoSom, Mathf.Abs(v)); soma += v * v; n++; }
                yield return null;
            }
            r.volumeMedio = n == 0 ? 0 : (float)Math.Sqrt(soma / n);
            r.mudo = EditorUtility.audioMasterMute;
            r.sons.AddRange(vistos);
        }
    }
}
