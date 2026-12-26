using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;

namespace AmazonSurvival
{
    /// <summary>O sobrevivente: anda, corre, pula, nada, mergulha, bate, atira, colhe, bebe e monta.</summary>
    public sealed class Jogador : MonoBehaviour
    {
        const float TROTE = 3.3f, PASSO = 1.5f, CORRIDA = 6f, NADO = 1.9f, GRAVIDADE = -19, PULO = 6.4f, ALCANCE = 3.3f;
        CharacterController cc;
        [NonSerialized] public Personagem corpo;
        [NonSerialized] public Criatura montaria;
        [NonSerialized] public bool nadando, submerso, correndo, mirando;
        [NonSerialized] public int casa;
        [NonSerialized] public string flecha = "flecha";
        [NonSerialized] public string dica;
        [NonSerialized] public Criatura naMira;
        float vy, topo, ocupado, inclina, tempoAr;
        Vector3 plano, olhar;
        IInterage alvoE;
        bool aguaPerto;
        readonly RaycastHit[] hits = new RaycastHit[24];
        readonly Collider[] perto = new Collider[24];

        static Keyboard T => Keyboard.current;
        static Mouse M => Mouse.current;
        public Pilha Pilha => Jogo.I.mochila.casas[casa];
        public Item NaMao => Inventario.Vazia(Pilha) ? null : Pilha.Item;
        public Vector3 Peito => transform.position + Vector3.up * 1.25f;

        void Awake()
        {
            gameObject.layer = 2; // fora dos raios de mira
            cc = gameObject.AddComponent<CharacterController>();
            cc.height = 1.74f; cc.radius = 0.3f; cc.center = new Vector3(0, 0.89f, 0); cc.slopeLimit = 56; cc.stepOffset = 0.45f; cc.skinWidth = 0.03f;
            corpo = new GameObject("Corpo") { layer = 2 }.AddComponent<Personagem>();
            corpo.transform.SetParent(transform, false);
        }

        // ---------- salvar e carregar ----------
        public void Aplica(Estado e)
        {
            if (montaria) Desmonta();
            Teleporta(e.pos);
            transform.rotation = Quaternion.Euler(0, e.giro, 0);
            corpo.vestido.Clear();
            for (int i = 0; i < e.encaixes.Count && i < e.roupas.Count; i++) corpo.vestido[e.encaixes[i]] = e.roupas[i];
            corpo.Monta(e.aparencia);
            e.mochila.mudou = () => corpo.Segura(NaMao?.id);
            corpo.Segura(NaMao?.id);
            pes = null;
        }
        public void Guarda(Estado e)
        {
            e.pos = transform.position;
            e.giro = transform.eulerAngles.y;
            e.aparencia = corpo.aparencia;
            e.encaixes.Clear(); e.roupas.Clear();
            foreach (var p in corpo.vestido) if (!string.IsNullOrEmpty(p.Value)) { e.encaixes.Add(p.Key); e.roupas.Add(p.Value); }
        }
        public void Teleporta(Vector3 p) { cc.enabled = false; transform.position = p; cc.enabled = true; vy = 0; topo = p.y; plano = Vector3.zero; }
        public void PoeNoChao()
        {
            var p = transform.position;
            float h = Jogo.I.mundo.Altura(p.x, p.z);
            // da cintura primeiro: dentro de casa, de mais alto acertaria o piso de cima
            foreach (float alto in new[] { 1.2f, 3 })
                if (Physics.Raycast(p + Vector3.up * alto, Vector3.down, out var r, alto + 9, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore)) { h = Mathf.Max(h, r.point.y); break; }
            Teleporta(new Vector3(p.x, Mathf.Max(h, -1.3f) + 0.05f, p.z));
        }

        // ---------- quadro a quadro ----------
        void Update()
        {
            var j = Jogo.I;
            ocupado -= Time.deltaTime;
            if (j.fase != Fase.Jogando) { dica = null; if (corpo.anim != null && j.fase != Fase.Morto) corpo.anim.Corpo("parado"); if (j.fase == Fase.Morto && cc.enabled) cc.Move(Vector3.down * (Time.deltaTime * 4)); return; }
            bool livre = !j.ui.Aberta && T != null && M != null;
            if (montaria) Cavalga(livre); else Anda(livre);
            Procura();
            if (!livre) { mirando = false; j.obras.Para(); return; }
            Teclas();
        }

        Vector2 Direcao(bool livre) => !livre ? Vector2.zero : Vector2.ClampMagnitude(new Vector2((T.dKey.isPressed ? 1 : 0) - (T.aKey.isPressed ? 1 : 0), (T.wKey.isPressed ? 1 : 0) - (T.sKey.isPressed ? 1 : 0)), 1);

        void Anda(bool livre)
        {
            var j = Jogo.I;
            float dt = Time.deltaTime;
            var d2 = Direcao(livre);
            var cam = j.camera3;
            var quer = Quaternion.Euler(0, cam.yaw, 0) * new Vector3(d2.x, 0, d2.y);
            var p = transform.position;
            float fundo = j.mundo.Altura(p.x, p.z);
            bool agua = fundo < -1.12f && p.y < -1.05f;
            if (agua && !nadando) { Som.Toca(vy < -5 ? "mergulho" : "nado", new Vector3(p.x, 0, p.z), 1, 40); tBraco = 0.9f; nadando = true; vy *= 0.25f; }
            if (!agua && nadando && (fundo > -1.05f || p.y > -0.6f)) nadando = false;
            submerso = p.y < -1.62f;
            bool pesado = j.mochila.Peso > j.mochila.pesoMax;
            correndo = livre && T.leftShiftKey.isPressed && d2.y > 0.1f && j.vitais.energia > 1 && !pesado && !mirando;
            float v;
            if (nadando)
            {
                v = NADO * (correndo ? 1.5f : 1);
                bool desce = livre && (T.cKey.isPressed || T.leftCtrlKey.isPressed), sobe = livre && T.spaceKey.isPressed;
                // boia com a cabeça de fora; C mergulha, espaço sobe
                float alvoY = desce ? -1.6f : sobe ? 1.8f : submerso && d2.sqrMagnitude > 0 ? -Mathf.Sin(cam.pitch * Mathf.Deg2Rad) * v : Mathf.Clamp((-1.34f - p.y) * 2.2f, -1, submerso ? 0.35f : 1);
                if (sobe && p.y > -1.36f) alvoY = 0;
                vy = Mathf.Lerp(vy, alvoY, dt * 4);
                topo = p.y;
                tempoAr = 0;
            }
            else
            {
                v = (livre && T.leftAltKey.isPressed || mirando ? PASSO : correndo ? CORRIDA : TROTE) * (pesado ? 0.5f : 1);
                if (p.y < -0.35f) v *= 0.62f; // andando dentro d'água
                if (cc.isGrounded)
                {
                    if (tempoAr > 0.3f) { Pisa(Mathf.Clamp(tempoAr, 0.7f, 1)); if (topo - p.y > 2.2f) Som.Toca("queda", p, Mathf.InverseLerp(1, 6, topo - p.y), 25); }
                    if (tempoAr > 0.25f && topo - p.y > 5) Fere((topo - p.y - 5) * 9, "A queda machucou.");
                    tempoAr = 0;
                    topo = p.y;
                    vy = -3;
                    if (livre && T.spaceKey.wasPressedThisFrame && j.vitais.energia > 8) { vy = PULO; j.vitais.energia -= 6; corpo.anim.Corpo("pular", 1.15f, 0.08f); tempoAr = 0.16f; }
                }
                else { vy += GRAVIDADE * dt; topo = Mathf.Max(topo, p.y); tempoAr += dt; }
            }
            plano = Vector3.Lerp(plano, quer * v, 1 - Mathf.Exp(-dt * (nadando ? 3 : cc.isGrounded ? 12 : 2.5f)));
            var mov = plano;
            if (nadando) { var (cx, cz) = j.mundo.Correnteza(p.x, p.z); mov += new Vector3(cx, 0, cz); }
            cc.Move((mov + Vector3.up * vy) * dt);
            // para onde o corpo olha
            if (mirando || ocupado > 0) olhar = cam.FrentePlana; else if (quer.sqrMagnitude > 0.01f) olhar = quer;
            if (olhar.sqrMagnitude > 0.01f) transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(olhar), 1 - Mathf.Exp(-dt * 12));
            Anima(plano.magnitude, dt);
            if (nadando && plano.magnitude > 0.4f && (tBraco -= dt * (correndo ? 1.4f : 1)) < 0) { tBraco = 1.15f; Som.Toca("nado", new Vector3(p.x, Mathf.Min(0, p.y + 1.4f), p.z), submerso ? 0.3f : 0.65f, 25); }
        }

        // ---------- passos ----------
        Pegada[] pes;
        float tBraco;
        void LateUpdate()
        {
            if (!corpo.peE || !corpo.peD) return;
            pes ??= new[] { new Pegada(), new Pegada() };
            bool a = pes[0].Pisou(transform.InverseTransformPoint(corpo.peE.position).z), b = pes[1].Pisou(transform.InverseTransformPoint(corpo.peD.position).z);
            if (!a && !b || montaria || nadando || !cc.enabled || !cc.isGrounded || Jogo.I.fase != Fase.Jogando) return;
            float v = plano.magnitude;
            if (v > 0.4f) Pisa(v < 1.8f ? 0.4f : v < 4 ? 0.7f : 1);
        }
        void Pisa(float forca)
        {
            string piso = Som.Piso(transform.position);
            Som.Toca("passo_" + piso, transform.position, forca, 26);
        }

        void Anima(float v, float dt)
        {
            var a = corpo.anim;
            if (nadando) a.Corpo("nadar", v > 0.3f ? 0.95f : 0.45f, 0.3f);
            else if (!cc.isGrounded && tempoAr > 0.14f) { if (tempoAr > 0.35f) a.Corpo("pular", 0.35f, 0.2f); }
            else if (v < 0.25f) a.Corpo("parado");
            else if (v < 2.3f) a.Corpo("andar", Mathf.Max(0.6f, v / 1.4f));
            else a.Corpo("correr", Mathf.Lerp(0.8f, 1.35f, Mathf.InverseLerp(TROTE, CORRIDA, v)));
            // deitado na água ao nadar, girando em torno do quadril
            inclina = Mathf.Lerp(inclina, nadando ? (v > 0.3f ? 58 : 14) + (submerso ? Jogo.I.camera3.pitch * 0.4f : 0) : 0, dt * 4);
            var q = Quaternion.Euler(inclina, 0, 0);
            var quadril = new Vector3(0, 0.95f, 0);
            corpo.transform.localRotation = q;
            corpo.transform.localPosition = quadril - q * quadril + Vector3.up * (nadando ? inclina / 58 * 0.28f : 0);
        }

        // ---------- mira e interação ----------
        void Procura()
        {
            var cam = Jogo.I.cam.transform;
            alvoE = null; dica = null; aguaPerto = false; naMira = null;
            var ini = cam.position;
            float ate = Vector3.Distance(ini, Peito) + ALCANCE + (montaria ? 3 : 0);
            int n = Physics.SphereCastNonAlloc(ini, 0.16f, cam.forward, hits, Mathf.Max(ate, 26), Physics.DefaultRaycastLayers, QueryTriggerInteraction.Collide);
            Array.Sort(hits, 0, n, Ordem.X);
            Vector3 fim = ini + cam.forward * ate;
            for (int i = 0; i < n; i++)
            {
                var h = hits[i];
                if (h.distance <= 0) continue;
                var cr = h.collider.GetComponentInParent<Criatura>();
                if (cr && cr == montaria) continue;
                if (cr && !naMira) naMira = cr;
                if ((h.point - Peito).magnitude > ALCANCE + (cr ? cr.especie.comprimento * 0.3f : 0)) { if (!h.collider.isTrigger) break; continue; }
                var alvo = h.collider.GetComponentInParent<IInterage>();
                if (alvo != null && alvo.Dica() is string s) { alvoE = alvo; dica = s; break; }
                if (!h.collider.isTrigger) { fim = h.point; break; }
            }
            if (alvoE == null && (fim - Peito).magnitude < ALCANCE + 1)
            {
                // nada bem no meio da mira: aceita o que estiver ao lado
                int k = Physics.OverlapSphereNonAlloc(fim, 0.55f, perto, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Collide);
                float m = float.MaxValue;
                for (int i = 0; i < k; i++)
                {
                    var a = perto[i].GetComponentInParent<IInterage>();
                    if (a == null || ReferenceEquals(a, montaria)) continue;
                    float d = (perto[i].bounds.center - fim).sqrMagnitude;
                    if (d < m && a.Dica() is string s) { m = d; alvoE = a; dica = s; }
                }
            }
            if (alvoE == null && cam.forward.y < -0.02f)
            {
                var a = ini + cam.forward * (ini.y / -cam.forward.y);
                if (ini.y > 0 && (a - transform.position).XZ().magnitude < 2.6f && Jogo.I.mundo.Altura(a.x, a.z) < -0.08f) { aguaPerto = true; dica = NaMao?.id == "cantil" ? "[E] Encher o cantil" : "[E] Beber água"; }
            }
            if (nadando && alvoE == null && !submerso) { aguaPerto = true; dica ??= "[E] Beber água"; }
        }
        sealed class Ordem : IComparer<RaycastHit> { public static readonly Ordem X = new Ordem(); public int Compare(RaycastHit a, RaycastHit b) => a.distance.CompareTo(b.distance); }

        void Teclas()
        {
            var j = Jogo.I;
            for (int i = 0; i < 8; i++) if (T[Key.Digit1 + i].wasPressedThisFrame) Escolhe(i);
            float roda = M.scroll.ReadValue().y;
            if (Mathf.Abs(roda) > 0.01f && !j.obras.Construindo) Escolhe((casa + (roda < 0 ? 1 : 7)) % 8);
            mirando = NaMao?.id == "arco" && M.rightButton.isPressed && !montaria;
            bool janela = j.ui.quadroJanela == Time.frameCount;
            if (T.eKey.wasPressedThisFrame && ocupado <= 0 && !janela)
            {
                if (alvoE != null) alvoE.Interage();
                else if (aguaPerto) Bebe();
            }
            if (T.fKey.wasPressedThisFrame)
            {
                if (montaria) Desmonta();
                else if (naMira && naMira.doma.domado && naMira.especie.montavel && !naMira.morto && (naMira.transform.position - transform.position).magnitude < ALCANCE + naMira.especie.comprimento * 0.5f) Monta(naMira);
            }
            if (T.bKey.wasPressedThisFrame && !janela)
            {
                var c = montaria ? montaria : naMira;
                if (c && c.bolsa != null && !c.morto && (c.transform.position - transform.position).magnitude < ALCANCE + c.especie.comprimento * 0.6f) { j.ui.Abre(c.bolsa, "Bolsa: " + c.Titulo, "bolsa"); return; }
            }
            if (T.tKey.wasPressedThisFrame && NaMao?.id == "arco") { flecha = flecha == "flecha" ? "flecha_timbo" : "flecha"; j.Aviso("Munição: " + Catalogo.Itens[flecha].nome.ToLower()); }
            j.obras.Construtor(NaMao, M, T);
            // depois de construir, só volta a bater quando soltar o botão
            if (j.obras.Construindo) trava = true; else if (!M.leftButton.isPressed) trava = false;
            if (M.leftButton.isPressed && ocupado <= 0 && !trava) Usa();
        }

        bool trava;
        void Escolhe(int i) { casa = i; corpo.Segura(NaMao?.id); Jogo.I.ui.Barra(); }

        void Bebe()
        {
            var j = Jogo.I;
            if (NaMao?.id == "cantil") { Som.Toca("passo_agua", Peito, 0.8f, 15); Pilha.uso = 0; j.mochila.mudou?.Invoke(); j.Aviso("Cantil cheio."); return; }
            Gesto("beber", 1.6f);
            Som.Toca("bebe", Peito, 0.9f, 15);
            j.vitais.Bebe(28);
        }

        /// <summary>Toca um gesto e trava as mãos até ele acabar.</summary>
        public void Gesto(string clipe, float vel) { corpo.anim.Gesto(clipe, vel); ocupado = corpo.anim.Duracao(clipe) / vel * 0.92f; }

        /// <summary>Botão esquerdo: come, bebe do cantil, atira ou bate.</summary>
        void Usa()
        {
            var j = Jogo.I;
            var it = NaMao;
            if (montaria) { if (it?.id != "arco") { montaria.AtacaFrente(); return; } }
            if (it != null && it.tipo == Tipo.Comida) { if (M.leftButton.wasPressedThisFrame) Come(casa); return; }
            if (it != null && it.id == "cantil")
            {
                if (!M.leftButton.wasPressedThisFrame) return;
                if (Pilha.uso >= it.durabilidade) { j.Aviso("Cantil vazio. Encha no rio."); return; }
                Pilha.uso++;
                j.mochila.mudou?.Invoke();
                Gesto("beber", 1.6f);
                Som.Toca("bebe", Peito, 0.9f, 15);
                j.vitais.Bebe(35);
                return;
            }
            if (it != null && it.tipo != Tipo.Arma && it.tipo != Tipo.Ferramenta) it = null;
            if (it?.id == "arco") { Atira(it); return; }
            if (j.vitais.energia < 5) { if (M.leftButton.wasPressedThisFrame) j.Aviso("Sem fôlego. Descanse um pouco."); return; }
            j.vitais.energia -= 5;
            string clipe = it?.animacao == "machado" ? "machado" : "espada";
            float vel = it == null ? 1.35f : clipe == "machado" ? 0.95f : 1.1f;
            Gesto(clipe, vel);
            StartCoroutine(Acerta(it, casa, corpo.anim.Duracao(clipe) / vel * 0.76f));
        }

        public void Come(int i)
        {
            var j = Jogo.I;
            var p = j.mochila.casas[i];
            if (Inventario.Vazia(p) || p.Item.tipo != Tipo.Comida) return;
            var it = p.Item;
            if (!j.vitais.Come(it)) return;
            if (--p.n <= 0) j.mochila.casas[i] = null;
            j.mochila.mudou?.Invoke();
            Gesto("beber", 2.2f);
            Som.Toca("come", Peito, 0.9f, 15);
        }

        // ---------- roupa ----------
        public bool Veste(int i)
        {
            var inv = Jogo.I.mochila;
            var p = inv.casas[i];
            if (Inventario.Vazia(p) || p.Item.tipo != Tipo.Roupa) return false;
            string enc = p.Item.encaixe, id = p.id;
            // o macacão ocupa o lugar da blusa e da calça
            var sai = enc == "corpo" ? new[] { "corpo", "torso", "pernas" } : enc == "torso" || enc == "pernas" ? new[] { enc, "corpo" } : new[] { enc };
            var tira = Array.FindAll(sai, s => corpo.vestido.TryGetValue(s, out var v) && !string.IsNullOrEmpty(v));
            int livres = 1 + Array.FindAll(inv.casas, Inventario.Vazia).Length;
            if (tira.Length > livres) { Jogo.I.Aviso("Abra espaço na mochila para trocar de roupa."); return false; }
            inv.casas[i] = null;
            foreach (var s in tira) { inv.Poe(corpo.vestido[s], 1); corpo.vestido.Remove(s); }
            corpo.vestido[enc] = id;
            corpo.Atualiza();
            Som.Tela("veste");
            inv.mudou?.Invoke();
            return true;
        }
        public void Despe(string enc)
        {
            if (!corpo.vestido.TryGetValue(enc, out var id) || string.IsNullOrEmpty(id)) return;
            if (Jogo.I.mochila.Poe(id, 1) > 0) { Jogo.I.Aviso("Mochila cheia."); return; }
            corpo.vestido.Remove(enc);
            corpo.Atualiza();
            Som.Tela("veste");
        }

        /// <summary>Ponto do mundo no centro da tela.</summary>
        Vector3 Mira(float max)
        {
            var c = Jogo.I.cam.transform;
            float m = max;
            int n = Physics.RaycastNonAlloc(c.position, c.forward, hits, max, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Collide);
            float minimo = Vector3.Dot(Peito - c.position, c.forward) + 0.2f;
            for (int i = 0; i < n; i++)
            {
                if (hits[i].distance < minimo || hits[i].distance >= m || hits[i].collider.isTrigger && hits[i].collider.GetComponentInParent<IAlvo>() == null) continue;
                if (montaria && hits[i].collider.GetComponentInParent<Criatura>() == montaria) continue;
                m = hits[i].distance;
            }
            return c.position + c.forward * m;
        }

        IEnumerator Acerta(Item it, int i, float atraso)
        {
            // o ar assobia um instante antes de o golpe chegar
            yield return new WaitForSeconds(Mathf.Max(0, atraso - 0.15f));
            Som.Toca("golpe_ar", Peito, it == null ? 0.5f : 0.9f, 18, it == null ? 1.2f : 1);
            yield return new WaitForSeconds(Mathf.Min(atraso, 0.15f));
            if (Jogo.I.fase != Fase.Jogando || montaria) yield break;
            var dir = (Mira(12) - Peito).normalized;
            float alc = it?.alcance ?? 1.9f;
            int n = Physics.SphereCastNonAlloc(Peito - dir * 0.3f, 0.34f, dir, hits, alc + 0.3f, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Collide);
            Array.Sort(hits, 0, n, Ordem.X);
            // criatura na frente tem prioridade; depois, a coisa sólida mais perto; por último, o mato
            IAlvo alvo = null;
            Vector3 onde = Peito + dir * alc;
            int melhor = 0;
            bool parede = false;
            for (int k = 0; k < n; k++)
            {
                var a = hits[k].collider.GetComponentInParent<IAlvo>();
                if (a == null) { if (!hits[k].collider.isTrigger && melhor == 0) { onde = hits[k].distance > 0 ? hits[k].point : onde; parede |= hits[k].collider.GetComponentInParent<PecaViva>() || hits[k].collider.GetComponentInParent<MovelVivo>(); } continue; }
                int nota = a is Criatura c ? (c.doma.domado || c.morto ? 0 : 3) : hits[k].collider.isTrigger ? 1 : 2;
                if (nota <= melhor) continue;
                melhor = nota; alvo = a; onde = hits[k].distance > 0 ? hits[k].point : Perto(hits[k].collider);
            }
            if (alvo == null) { if (parede) Som.Toca("corte", onde, 0.55f, 30); yield break; }
            alvo.Leva(new Golpe { dano = (it?.dano ?? 5) * Jogo.I.vitais.forca, item = it, ponto = onde, direcao = dir, doJogador = true });
            Jogo.I.camera3.Treme(onde, 0.12f);
            if (it != null && !Inventario.Vazia(Jogo.I.mochila.casas[i]) && Jogo.I.mochila.casas[i].id == it.id && Jogo.I.mochila.Gasta(i)) { Som.Toca("quebra", Peito, 1, 20); Jogo.I.Aviso($"{it.nome} quebrou."); }
        }

        // ClosestPoint não aceita malha côncava (pedras e troncos)
        Vector3 Perto(Collider c) => c is MeshCollider m && !m.convex ? c.bounds.ClosestPoint(Peito) : c.ClosestPoint(Peito);

        void Atira(Item arco)
        {
            var j = Jogo.I;
            if (!M.leftButton.wasPressedThisFrame) return;
            if (j.mochila.Conta(flecha) == 0)
            {
                string outra = flecha == "flecha" ? "flecha_timbo" : "flecha";
                if (j.mochila.Conta(outra) == 0) { j.Aviso("Sem flechas."); return; }
                flecha = outra;
            }
            if (!montaria) Gesto("arco", 1.9f); else ocupado = 1.1f;
            Som.Toca("arco_puxa", Peito, 0.8f, 12);
            StartCoroutine(Solta(arco, casa));
        }
        IEnumerator Solta(Item arco, int i)
        {
            yield return new WaitForSeconds(corpo.anim.Duracao("arco") / 1.9f * 0.5f);
            var j = Jogo.I;
            if (j.fase != Fase.Jogando || !j.mochila.Tira(flecha, 1)) yield break;
            var ini = Peito + Vector3.up * (montaria ? 0.5f : 0.2f) + j.camera3.FrentePlana * 0.45f;
            Som.Toca("arco_solta", ini, 1, 35);
            var alvo = Mira(140);
            float dist = Vector3.Distance(ini, alvo);
            Flecha.Solta(ini, (alvo - ini).normalized + Vector3.up * dist * 0.0012f, arco.dano * j.vitais.forca, Catalogo.Itens[flecha].torpor, flecha);
            if (j.mochila.Gasta(i)) { Som.Toca("quebra", Peito, 1, 20); j.Aviso("O arco quebrou."); }
        }

        // ---------- montaria ----------
        void Monta(Criatura c)
        {
            montaria = c;
            c.Cavaleiro(true);
            cc.enabled = false;
            nadando = submerso = correndo = false;
            corpo.montado = true;
            corpo.transform.localRotation = Quaternion.identity;
            corpo.transform.localPosition = Vector3.zero;
            inclina = 0;
            corpo.anim.Corpo("parado");
            Jogo.I.Aviso("F para desmontar. Botão esquerdo: o animal ataca.");
        }
        public void Desmonta()
        {
            if (!montaria) return;
            var c = montaria;
            montaria = null;
            corpo.montado = false;
            if (c) { c.Cavaleiro(false); Teleporta(c.transform.position + c.transform.right * (c.largura + 0.7f) + Vector3.up * 0.4f); }
            else cc.enabled = true;
            PoeNoChao();
        }
        void Cavalga(bool livre)
        {
            var d = Direcao(livre);
            correndo = false;
            montaria.Guia(Quaternion.Euler(0, Jogo.I.camera3.yaw, 0) * new Vector3(d.x, 0, d.y), livre && T.leftShiftKey.isPressed);
        }
        /// <summary>Chamado pela montaria depois de animar os ossos.</summary>
        public void Senta(Vector3 assento, Quaternion giro) => transform.SetPositionAndRotation(assento - giro * Vector3.up * 0.86f, giro);

        // ---------- dano e morte ----------
        public void Fere(float dano, string aviso = null)
        {
            var j = Jogo.I;
            if (j.fase != Fase.Jogando) return;
            float d = j.vitais.Fere(dano, aviso == null ? corpo.Armadura : 0);
            if (d < 0.5f) return;
            j.ui.Dor(d);
            if (Time.time > tGemido) { tGemido = Time.time + 0.7f; Som.Toca("dor", Peito + Vector3.up * 0.3f, Mathf.Lerp(0.6f, 1, d / 30), 25, Garganta); }
            j.camera3.Treme(transform.position, Mathf.Clamp(d / 40, 0.15f, 0.8f));
            if (aviso != null) j.Aviso(aviso);
        }

        float tGemido;
        float Garganta => corpo.aparencia.corpo == "f" ? 1.28f : 1;
        public void Morre()
        {
            var j = Jogo.I;
            if (j.fase == Fase.Morto) return;
            Desmonta();
            j.fase = Fase.Morto;
            Som.Toca("morre", Peito, 1, 30, Garganta);
            Som.Toca("queda", transform.position, 0.8f, 25);
            StopAllCoroutines();
            j.obras.Para();
            // as coisas ficam numa trouxa no lugar da morte
            var bolsa = new Inventario(40);
            for (int i = 0; i < 40; i++) { bolsa.casas[i] = j.mochila.casas[i]; j.mochila.casas[i] = null; }
            if (Array.Exists(bolsa.casas, c => !Inventario.Vazia(c)))
            {
                var p = transform.position;
                p.y = Mathf.Max(p.y, j.mundo.Altura(p.x, p.z));
                j.obras.PoeMovel("bau", p, transform.eulerAngles.y, bolsa, true);
            }
            corpo.Segura(null);
            corpo.anim.Corpo("coletar", 0.5f, 0.3f);
            j.ui.MostraMorte();
        }
        public void Renasce()
        {
            var j = Jogo.I;
            j.vitais.Renasce();
            Vector3 p;
            if (j.estado.temCama) p = j.estado.cama;
            else { var (x, z) = j.mundo.PontoInicial(); p = new Vector3(x, j.mundo.Altura(x, z) + 0.1f, z); }
            Teleporta(p);
            j.mochila.mudou?.Invoke();
            j.Comeca(false, null);
        }
    }

    /// <summary>Flecha em voo: cai com a gravidade, crava no que acertar e pode ser recolhida.</summary>
    public sealed class Flecha : MonoBehaviour, IInterage
    {
        Vector3 v;
        float dano, torpor, t;
        string item;
        bool parada, molhou;

        public static void Solta(Vector3 p, Vector3 dir, float dano, float torpor, string item)
        {
            var par = Jogo.I.acervo.Acha("flecha");
            var go = par != null && par.prefab ? Instantiate(par.prefab) : new GameObject("flecha");
            foreach (var c in go.GetComponentsInChildren<Collider>()) Destroy(c);
            var f = new GameObject("Flecha").AddComponent<Flecha>();
            // o modelo aponta para +Y; aqui ele passa a apontar para a frente, com a ponta na origem
            go.transform.SetParent(f.transform, false);
            go.transform.localRotation = Quaternion.Euler(90, 0, 0);
            go.transform.localPosition = new Vector3(0, 0, -0.78f);
            f.transform.position = p;
            f.v = dir.normalized * 46;
            f.dano = dano; f.torpor = torpor; f.item = item;
            f.transform.rotation = Quaternion.LookRotation(f.v);
        }

        void Update()
        {
            t += Time.deltaTime;
            if (parada) { if (t > 120) Destroy(gameObject); return; }
            if (t > 8) { Destroy(gameObject); return; }
            float dt = Time.deltaTime;
            v += Vector3.down * 9.8f * dt;
            if (transform.position.y < 0) { if (!molhou) { molhou = true; Som.Toca("passo_agua", transform.position, 0.8f, 45, 1.2f); } v *= Mathf.Exp(-dt * 3); } // a água freia
            var passo = v * dt;
            foreach (var h in Hits(passo))
            {
                var alvo = h.collider.GetComponentInParent<IAlvo>();
                if (h.collider.isTrigger && !(alvo is Criatura) && !(alvo is Peixe)) continue;
                var cr = alvo as Criatura;
                if (cr && cr == Jogo.I.jogador.montaria) continue;
                transform.position = h.point + v.normalized * 0.12f;
                // árvore e parede não sofrem com flecha
                if (cr || alvo is Peixe) alvo.Leva(new Golpe { dano = torpor > 0 ? dano * 0.35f : dano, torpor = torpor, ponto = h.point, direcao = v.normalized, doJogador = true, item = Catalogo.Itens["arco"] });
                else if (h.collider is TerrainCollider) Som.Toca("passo_" + Som.Piso(h.point), h.point, 0.8f, 40, 1.15f);
                else Som.Toca("flecha_crava", h.point, 1, 55);
                parada = true;
                t = 0;
                if (cr || alvo is Peixe) transform.SetParent(((Component)alvo).transform, true);
                else { var c = gameObject.AddComponent<SphereCollider>(); c.isTrigger = true; c.radius = 0.35f; }
                return;
            }
            transform.position += passo;
            transform.rotation = Quaternion.LookRotation(v);
        }
        IEnumerable<RaycastHit> Hits(Vector3 passo)
        {
            var r = Physics.RaycastAll(transform.position, passo.normalized, passo.magnitude, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Collide);
            Array.Sort(r, (a, b) => a.distance.CompareTo(b.distance));
            return r;
        }
        public string Dica() => parada ? "[E] Pegar flecha" : null;
        public void Interage() { Som.Toca("pega", transform.position, 1, 12); Jogo.I.Recebe(item, 1); Destroy(gameObject); }
    }
}
