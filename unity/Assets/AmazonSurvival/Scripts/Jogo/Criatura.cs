using System;
using System.Collections.Generic;
using UnityEngine;

namespace AmazonSurvival
{
    /// <summary>
    /// Cérebro e corpo de um animal. Carnívoro caça: ronda em círculos, dá o bote e recua. Herbívoro só briga se apanhar.
    /// Domado, segue, espera, defende o dono e pode ser montado.
    /// </summary>
    public sealed class Criatura : MonoBehaviour, IAlvo, IInterage
    {
        public enum Modo { Passeia, Para, Come, Deita, Ronda, Avanca, Bote, Recua, Ruge, Foge, Segue, Fica }
        [NonSerialized] public Especie especie;
        [NonSerialized] public Doma doma;
        [NonSerialized] public string nome;
        [NonSerialized] public Inventario bolsa;
        [NonSerialized] public float vida, largura = 0.5f;
        [NonSerialized] public bool morto;
        [NonSerialized] public Modo modo = Modo.Passeia;
        static int contador;
        int id;
        Transform modelo;
        RigBicho rig;
        Rigidbody corpo;
        float vel, rumo, rumoAlvo, t, relogio, sentido = 1, pulo, vPulo, deita, ruge, come, agacha, morte, esperaMordida, raiva, inclX, desvio, tDesvio, altura;
        float tVoz, voz = 1;
        int pisadas;
        Modo antes = Modo.Passeia;
        bool mordeu, guiado;
        Criatura presa; // alvo quando ajuda o dono ou briga com outro animal
        Vector3 casaPos;
        Vector3 guiaDir;
        bool guiaCorre;

        public static Criatura Cria(Especie e, Vector3 p, Transform pai)
        {
            var par = Jogo.I.acervo.Acha(e.id);
            if (par == null || !par.prefab) return null;
            var c = new GameObject(e.nome).AddComponent<Criatura>();
            c.transform.SetParent(pai, false);
            c.transform.position = p;
            c.Prepara(e, par);
            return c;
        }

        void Prepara(Especie e, Acervo.Par par)
        {
            especie = e;
            doma = new Doma(e.id);
            vida = e.vida;
            id = ++contador;
            modelo = Instantiate(par.prefab, transform).transform;
            modelo.localPosition = Vector3.zero;
            modelo.localRotation = Quaternion.identity;
            altura = par.tamanho.y;
            largura = Mathf.Clamp(par.tamanho.x * 0.42f, 0.14f, 1.3f);
            foreach (var c in modelo.GetComponentsInChildren<Collider>()) Destroy(c);
            var cap = gameObject.AddComponent<CapsuleCollider>();
            cap.direction = 2;
            cap.radius = Mathf.Min(largura, altura * 0.42f);
            cap.height = Mathf.Max(cap.radius * 2, e.comprimento * 0.78f);
            cap.center = new Vector3(0, Mathf.Max(cap.radius, altura * (e.comprimento > 5 ? 0.42f : 0.55f)), 0);
            corpo = gameObject.AddComponent<Rigidbody>();
            corpo.isKinematic = true;
            corpo.interpolation = RigidbodyInterpolation.None;
            rig = new RigBicho(transform, modelo, par.clipe, e.id == "cobra" || e.id == "sucuri");
            rumo = rumoAlvo = UnityEngine.Random.value * 360;
            transform.rotation = Quaternion.Euler(0, rumo, 0);
            casaPos = transform.position;
            sentido = UnityEngine.Random.value < 0.5f ? -1 : 1;
            relogio = UnityEngine.Random.Range(1, 5f);
            voz = UnityEngine.Random.Range(0.93f, 1.07f); // cada um tem a sua
            tVoz = UnityEngine.Random.Range(8f, 60f);
        }

        // ---------- voz e passo ----------
        bool Gigante => especie.comprimento > 5 && especie.id != "sucuri";
        /// <summary>"ruge", "ataca" ou "dor". Quem não tem o som pedido usa o de ataque.</summary>
        void Voz(string qual, float vol = 1, float tom = 1)
        {
            string s = especie.id + "_" + qual;
            if (!Som.Tem(s)) s = especie.id + "_ataca";
            Som.Toca(s, Boca, vol, Gigante ? 170 : especie.id == "onca" ? 95 : especie.id == "sucuri" ? 28 : 16, voz * tom, 0.03f);
            tVoz = UnityEngine.Random.Range(25f, 75f);
        }
        void Soa(float dt)
        {
            if (modo != antes)
            {
                // quem não ronda (as cobras) avisa ao partir para cima
                if (modo == Modo.Ruge || (modo == Modo.Avanca && antes < Modo.Ronda && !especie.rodeia)) Voz("ruge");
                antes = modo;
            }
            if (!doma.dormindo && (tVoz -= dt) < 0) Voz("ruge", 0.55f);
        }

        public bool Hostil => !morto && !doma.domado && !doma.dormindo && (especie.dieta == Dieta.Carnivoro || raiva > 0);
        float Raio => especie.comprimento * 0.36f;
        Vector3 Boca => transform.position + transform.forward * especie.comprimento * 0.46f + Vector3.up * altura * 0.6f;

        // ---------- ciclo ----------
        void Update()
        {
            float dt = Mathf.Min(Time.deltaTime, 0.05f);
            if (!morto && Jogo.I.fase == Fase.Jogando) Soa(dt);
            t += dt;
            esperaMordida -= dt;
            raiva = Mathf.Max(0, raiva - dt);
            if (Jogo.I.fase == Fase.Jogando) doma.Passa(dt);
            if (morto) { Tomba(dt); return; }
            if (vida < especie.vida && raiva <= 0) vida = Mathf.Min(especie.vida, vida + especie.vida * 0.004f * dt);
            float alvoVel = 0;
            if (doma.dormindo) { deita = Mathf.MoveTowards(deita, 1, dt * 1.2f); modo = Modo.Deita; }
            else if (guiado) { deita = Mathf.MoveTowards(deita, 0, dt * 2); alvoVel = Guiado(); }
            else { alvoVel = Pensa(dt); deita = Mathf.MoveTowards(deita, modo == Modo.Deita ? 1 : 0, dt); }
            ruge = Mathf.MoveTowards(ruge, modo == Modo.Ruge ? 1 : 0, dt * 4);
            come = Mathf.MoveTowards(come, modo == Modo.Come ? 1 : 0, dt * 2);
            agacha = Mathf.MoveTowards(agacha, modo == Modo.Ronda ? 1 : 0, dt * 2);
            Move(alvoVel, dt);
        }

        void LateUpdate()
        {
            float dt = Mathf.Min(Time.deltaTime, 0.05f);
            if (dt <= 0) return;
            bool longe = (transform.position - Jogo.I.cam.transform.position).sqrMagnitude > 130 * 130;
            if (!longe) rig.Anima(new RigBicho.Pose { vel = morto || doma.dormindo ? 0 : vel, andar = especie.andar, correr = especie.correr, deita = Mathf.Max(deita, 0), ruge = ruge, come = come, agacha = agacha, t = morto ? 0 : t, id = id }, dt, especie.comprimento);
            if (rig.Pisadas != pisadas)
            {
                pisadas = rig.Pisadas;
                if (Gigante && transform.position.y > -0.6f) { Som.Toca("passo_bicho", transform.position, Mathf.Lerp(0.5f, 1, vel / especie.correr), 75, 8 / (especie.comprimento + 1.5f) + 0.2f); if (!guiado) Jogo.I.camera3.Treme(transform.position, 0.05f); }
            }
            if (guiado && Jogo.I.jogador.montaria == this) Jogo.I.jogador.Senta(transform.position + transform.up * (altura * (especie.comprimento > 5 ? 0.62f : 0.93f)) - transform.forward * especie.comprimento * 0.02f, transform.rotation);
        }

        // ---------- decisões ----------
        float Pensa(float dt)
        {
            relogio -= dt;
            var j = Jogo.I;
            var pj = j.jogador.transform.position;
            float dJog = (pj - transform.position).XZ().magnitude;
            if (doma.domado) return Domado(dt, dJog, pj);

            // fogo espanta quem não tem o tamanho de um dinossauro
            if (Hostil && especie.comprimento < 5 && modo != Modo.Foge && j.obras.Perto("fogueira", transform.position, 9)) { modo = Modo.Foge; relogio = 4; }
            bool caca = Hostil && j.fase == Fase.Jogando && !(j.jogador.nadando && !especie.aquatico);
            float ve = especie.visao * (especie.noturno && j.relogio.Noite ? 1.35f : 1) * (raiva > 0 ? 2 : 1);
            if (caca && modo < Modo.Ronda && dJog < ve && j.fauna.PodeCacar(this))
            {
                modo = especie.rodeia ? (especie.comprimento > 5 || UnityEngine.Random.value < 0.4f ? Modo.Ruge : Modo.Ronda) : Modo.Avanca;
                relogio = modo == Modo.Ruge ? 1.6f : UnityEngine.Random.Range(3, 6f);
            }
            if (modo >= Modo.Ronda && modo <= Modo.Ruge && (!caca || dJog > ve * 1.7f)) { modo = Modo.Passeia; relogio = 3; }

            switch (modo)
            {
                case Modo.Ruge:
                    Olha(pj);
                    if (relogio <= 0) { modo = Modo.Ronda; relogio = UnityEngine.Random.Range(2.5f, 5); }
                    return 0;
                case Modo.Ronda: // em círculo, de lado, medindo a distância
                {
                    float anel = especie.comprimento * 0.7f + 4.5f;
                    var fora = (transform.position - pj).Plano().normalized;
                    var tang = Vector3.Cross(Vector3.up, fora) * sentido;
                    float erro = (dJog - anel) / anel;
                    Rumo(tang - fora * Mathf.Clamp(erro * 1.6f, -1, 1.4f));
                    if (UnityEngine.Random.value < dt * 0.12f) sentido = -sentido;
                    if (relogio <= 0 && dJog < anel * 1.6f) { modo = Modo.Avanca; relogio = 4; mordeu = false; }
                    return Mathf.Lerp(especie.andar * 1.5f, especie.correr * 0.75f, Mathf.Clamp01(erro));
                }
                case Modo.Avanca:
                    Olha(pj);
                    if (dJog < especie.alcance + Raio + 0.2f) Morde(null);
                    if (especie.id == "onca" && dJog < 5.5f && dJog > 2.6f && pulo <= 0 && !mordeu) { vPulo = 4.6f; modo = Modo.Bote; relogio = 0.95f; return especie.correr * 1.05f; }
                    if (mordeu || relogio <= 0) Recua();
                    return especie.correr;
                case Modo.Bote:
                    if (dJog < especie.alcance + Raio + 0.3f) Morde(null);
                    if (relogio <= 0) Recua();
                    return especie.correr * 1.05f;
                case Modo.Recua:
                {
                    var fora = (transform.position - pj).Plano().normalized;
                    Rumo(fora + Vector3.Cross(Vector3.up, fora) * sentido * 0.8f);
                    if (relogio <= 0) { modo = especie.rodeia ? Modo.Ronda : Modo.Avanca; mordeu = false; relogio = UnityEngine.Random.Range(2, 4.5f); }
                    return especie.correr * 0.6f;
                }
                case Modo.Foge:
                    Rumo((transform.position - pj).Plano());
                    if (relogio <= 0) { modo = Modo.Passeia; relogio = 3; }
                    return especie.correr;
                case Modo.Passeia:
                    if (relogio <= 0)
                    {
                        float r = UnityEngine.Random.value;
                        modo = r < 0.35f ? Modo.Para : r < 0.6f ? Modo.Come : r < 0.68f && !especie.noturno ? Modo.Deita : Modo.Passeia;
                        relogio = modo == Modo.Deita ? 18 : UnityEngine.Random.Range(4, 11f);
                        rumoAlvo = rumo + UnityEngine.Random.Range(-90, 90f);
                        if ((transform.position - casaPos).sqrMagnitude > 45 * 45) Rumo(casaPos - transform.position);
                    }
                    return especie.andar;
                default: // parado, comendo ou deitado
                    if (relogio <= 0) { modo = Modo.Passeia; relogio = UnityEngine.Random.Range(5, 12f); rumoAlvo = rumo + UnityEngine.Random.Range(-140, 140f); }
                    return 0;
            }
        }

        void Recua() { modo = Modo.Recua; relogio = UnityEngine.Random.Range(1.1f, 2.2f); sentido = UnityEngine.Random.value < 0.5f ? -1 : 1; }

        float Domado(float dt, float dJog, Vector3 pj)
        {
            if (presa && (presa.morto || presa.doma.domado || (presa.transform.position - pj).sqrMagnitude > 45 * 45)) presa = null;
            if (presa)
            {
                modo = Modo.Avanca;
                Olha(presa.transform.position);
                float d = (presa.transform.position - transform.position).XZ().magnitude;
                if (d < especie.alcance + Raio + presa.Raio) { Morde(presa); return 0; }
                return especie.correr;
            }
            if (modo == Modo.Fica) return 0;
            modo = Modo.Segue;
            float perto = especie.comprimento * 0.5f + 2.4f;
            if (dJog > 90) { transform.position = Jogo.I.fauna.Lugar(pj, 14, 22, especie) ?? transform.position; return 0; }
            if (dJog < perto) return 0;
            Rumo(pj - transform.position);
            return dJog > perto + 7 ? Mathf.Min(especie.correr, 7.5f) : Mathf.Lerp(especie.andar, 3.4f, Mathf.InverseLerp(perto, perto + 4, dJog));
        }

        void Morde(Criatura c)
        {
            if (esperaMordida > 0) return;
            esperaMordida = 1.5f;
            mordeu = true;
            Voz("ataca");
            if (c) { c.Leva(new Golpe { dano = especie.dano, ponto = c.transform.position + Vector3.up, direcao = transform.forward, criatura = this }); return; }
            var j = Jogo.I.jogador;
            if (Mathf.Abs(j.transform.position.y - transform.position.y) > altura + 0.8f) return; // está em cima da palafita
            // parede no meio do caminho protege
            if (Physics.Linecast(transform.position + Vector3.up * altura * 0.6f, j.Peito, out var h, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore) && h.collider.GetComponentInParent<CasaViva>()) return;
            if (j.montaria) j.montaria.Leva(new Golpe { dano = especie.dano, ponto = j.Peito, direcao = transform.forward, criatura = this });
            else j.Fere(especie.dano * UnityEngine.Random.Range(0.85f, 1.15f));
        }

        // ---------- montaria ----------
        public void Cavaleiro(bool sobe) { guiado = sobe; guiaDir = Vector3.zero; presa = null; modo = sobe ? Modo.Segue : Modo.Fica; }
        public void Guia(Vector3 dir, bool corre) { guiaDir = dir; guiaCorre = corre; }
        float Guiado()
        {
            if (guiaDir.sqrMagnitude < 0.01f) return 0;
            Rumo(guiaDir);
            return guiaCorre ? especie.correr : Mathf.Max(especie.andar * 1.6f, 2.6f);
        }
        public void AtacaFrente()
        {
            if (esperaMordida > 0) return;
            ruge = 1;
            Criatura m = null;
            float dm = float.MaxValue;
            foreach (var c in Jogo.I.fauna.todas)
            {
                if (!c || c == this || c.morto || c.doma.domado) continue;
                var v = (c.transform.position - transform.position).Plano();
                float d = v.magnitude - c.Raio - Raio;
                if (d < especie.alcance + 0.8f && Vector3.Angle(v, transform.forward) < 65 && d < dm) { dm = d; m = c; }
            }
            if (m) Morde(m);
            else { esperaMordida = 1.2f; Voz("ataca"); foreach (var h in Physics.OverlapSphere(Boca, especie.alcance * 0.5f + 0.5f, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore)) if (h.GetComponentInParent<PlantaViva>() is PlantaViva p) { p.Leva(new Golpe { dano = especie.dano, item = Catalogo.Itens["machado_pedra"], ponto = Boca, direcao = transform.forward, doJogador = true }); break; } }
        }

        // ---------- movimento ----------
        void Olha(Vector3 p) => Rumo(p - transform.position);
        void Rumo(Vector3 d) { if (d.Plano().sqrMagnitude > 1e-4f) rumoAlvo = Mathf.Atan2(d.x, d.z) * Mathf.Rad2Deg; }

        void Move(float alvoVel, float dt)
        {
            var mundo = Jogo.I.mundo;
            var p = transform.position;
            vel = Mathf.MoveTowards(vel, alvoVel, dt * (alvoVel > vel ? especie.correr * 1.1f : especie.correr * 2));
            if (vel > 0.05f || alvoVel > 0)
            {
                // desvia de árvore, pedra, parede e água funda
                if ((tDesvio -= dt) < 0) { tDesvio = 0.12f; desvio = Desvio(p); }
                float giro = Mathf.Lerp(190, 75, Mathf.InverseLerp(2, 10, especie.comprimento)) * (modo == Modo.Avanca || guiado ? 1.4f : 1);
                float antes = rumo;
                rumo = Mathf.MoveTowardsAngle(rumo, rumoAlvo + desvio, giro * dt);
                rig.virada = Mathf.DeltaAngle(antes, rumo) * Mathf.Deg2Rad / Mathf.Max(dt, 1e-3f);
            }
            else { rig.virada = 0; if (modo == Modo.Ruge || modo == Modo.Avanca) rumo = Mathf.MoveTowardsAngle(rumo, rumoAlvo, 90 * dt); }
            var f = Quaternion.Euler(0, rumo, 0) * Vector3.forward;
            p += f * vel * dt;
            // um não entra no outro
            foreach (var o in Jogo.I.fauna.todas)
            {
                if (!o || o == this || o.morto) continue;
                var d = (p - o.transform.position).Plano();
                float min = Raio + o.Raio;
                if (d.sqrMagnitude < min * min) p += (d.sqrMagnitude < 1e-3f ? transform.right : d.normalized) * (min - d.magnitude) * (o.especie.comprimento > especie.comprimento ? 0.5f : 0.15f);
            }
            if (!guiado && !morto)
            {
                var d = (p - Jogo.I.jogador.transform.position).Plano();
                float min = Raio * 0.8f + 0.35f;
                if (d.sqrMagnitude < min * min && d.sqrMagnitude > 1e-4f) p += d.normalized * (min - d.magnitude) * 0.6f;
            }
            float meio = especie.comprimento * 0.3f, hC = mundo.Altura(p.x, p.z), hF = mundo.Altura(p.x + f.x * meio, p.z + f.z * meio), hB = mundo.Altura(p.x - f.x * meio, p.z - f.z * meio);
            float chao = Mathf.Min(hC, (hF + hB) / 2 + 0.05f), boia = -altura * (especie.aquatico ? 0.55f : 0.72f);
            bool nada = chao < boia;
            if (nada) chao = boia + Mathf.Sin(t * 1.4f) * 0.03f;
            if (vPulo > 0 || pulo > 0) { pulo += vPulo * dt; vPulo -= 13 * dt; if (pulo <= 0) { pulo = 0; vPulo = 0; } }
            float baixa = deita * rig.Descida(altura) + agacha * altura * 0.1f;
            p.y = Mathf.Lerp(transform.position.y, chao - baixa + pulo, 1 - Mathf.Exp(-dt * (pulo > 0 ? 40 : 14)));
            float inc = nada ? 0 : Mathf.Clamp(-Mathf.Atan2(hF - hB, meio * 2) * Mathf.Rad2Deg, -20, 20);
            if (pulo > 0) inc = Mathf.Clamp(-vPulo * 5, -20, 20);
            inclX = Mathf.Lerp(inclX, inc, dt * 6);
            transform.SetPositionAndRotation(p, Quaternion.Euler(inclX, rumo, doma.dormindo ? deita * 24 : 0));
        }

        static readonly float[] LEQUE = { 0, 28, -28, 56, -56, 88, -88 };
        float Desvio(Vector3 p)
        {
            float dist = especie.comprimento * 0.55f + 1.2f + vel * 0.35f, raio = Mathf.Min(largura, 0.8f);
            var ini = p + Vector3.up * Mathf.Max(raio + 0.25f, altura * 0.4f);
            foreach (float a in LEQUE)
            {
                var d = Quaternion.Euler(0, rumoAlvo + a * sentido, 0) * Vector3.forward;
                if (!especie.aquatico && !guiado && Jogo.I.mundo.Altura(p.x + d.x * dist, p.z + d.z * dist) < -altura * 0.45f) continue;
                bool livre = true;
                foreach (var h in Physics.SphereCastAll(ini, raio, d, dist, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore))
                {
                    if (h.collider is TerrainCollider || h.collider.GetComponentInParent<Criatura>() || h.collider.GetComponentInParent<Jogador>()) continue;
                    // dinossauro grande atropela arvoreta
                    if (especie.comprimento > 5 && h.collider.GetComponentInParent<PlantaViva>() is PlantaViva v && v.especie.StartsWith("arvoreta")) continue;
                    livre = false;
                    break;
                }
                if (livre) return a * sentido;
            }
            return 150; // cercado: dá meia-volta
        }

        // ---------- dano, doma, dono ----------
        public void Leva(Golpe g)
        {
            if (morto || (doma.domado && g.doJogador)) return;
            vida -= g.dano;
            Som.Toca("acerto", g.ponto, 1, 45);
            if (vida > 0 && Time.time > tDor) { tDor = Time.time + 1.1f; Voz("dor", 0.9f); }
            Efeitos.Lascas(g.ponto, -g.direcao, new Color(0.3f, 0.03f, 0.02f), 7);
            if (g.torpor > 0) doma.Entorpece(g.torpor);
            else if (doma.dormindo) doma.Entorpece(-g.dano * 0.6f);
            if (g.torpor <= 0) doma.Machucado();
            raiva = 14;
            if (vida <= 0) { Morre(g); return; }
            if (doma.domado) { if (g.criatura && !guiado) presa = g.criatura; return; }
            if (doma.dormindo) return;
            if (g.criatura) presa = null;
            bool medo = especie.comprimento < 4 && vida < especie.vida * 0.3f;
            modo = medo ? Modo.Foge : Modo.Avanca;
            relogio = medo ? 7 : 5;
            mordeu = false;
            if (g.doJogador) foreach (var c in Jogo.I.fauna.todas) if (c && c.doma.domado && !c.morto && c.modo == Modo.Segue && c != this) c.presa = this;
        }

        float tDor;
        void Morre(Golpe g)
        {
            Voz("dor", 1, 0.78f);
            Som.Toca(Gigante ? "passo_bicho" : "queda", transform.position, 1, 60, Gigante ? 0.8f : 1);
            vida = 0;
            morto = true;
            if (guiado) Jogo.I.jogador.Desmonta();
            if (g.doJogador || (g.criatura && g.criatura.doma.domado)) Jogo.I.Experiencia(4 + especie.vida * 0.12f);
            if (doma.domado) Jogo.I.Aviso($"{Titulo} morreu.");
        }

        void Tomba(float dt)
        {
            morte += dt;
            float k = Mathf.Clamp01(morte * 1.4f);
            var p = transform.position;
            float chao = Jogo.I.mundo.Altura(p.x, p.z);
            p.y = Mathf.Lerp(p.y, Mathf.Max(chao, -altura * 0.5f) + largura * 0.55f * k, dt * 6);
            if (morte > 170) p.y -= (morte - 170) * 0.2f;
            transform.SetPositionAndRotation(p, Quaternion.Euler(0, rumo, 82 * k * k));
            if (morte > 180) Jogo.I.fauna.Remove(this);
        }

        public string Titulo => string.IsNullOrEmpty(nome) ? especie.nome : nome;
        string Comida() { foreach (var c in especie.gosta) if (Jogo.I.mochila.Conta(c) > 0) return c; return null; }
        bool Calmo => raiva <= 0 && modo < Modo.Ronda;

        public string Dica()
        {
            if (morto) return "[E] Aproveitar o animal";
            if (doma.domado) return $"{Titulo}: [E] {(modo == Modo.Fica ? "seguir" : "esperar")}{(especie.montavel ? " · [F] montar" : "")} · [B] bolsa";
            if (!doma.dormindo && !(especie.dieta == Dieta.Herbivoro && Calmo)) return null;
            var c = Comida();
            string pct = $" ({doma.progresso * 100:0}%)";
            if (c == null) return $"{especie.nome} aceita {Catalogo.Itens[especie.gosta[0]].nome.ToLower()}" + pct;
            return doma.espera > 0 ? "Comendo..." + pct : $"[E] Dar {Catalogo.Itens[c].nome.ToLower()}" + pct;
        }

        public void Interage()
        {
            var j = Jogo.I;
            if (morto)
            {
                bool lamina = j.jogador.NaMao?.id == "facao";
                foreach (var (item, n) in especie.da) j.Recebe(item, lamina ? Mathf.CeilToInt(n * 1.4f) : n);
                Som.Toca(lamina ? "corte" : "pega", transform.position, 0.9f, 20);
                j.jogador.Gesto("coletar", 1.4f);
                j.fauna.Remove(this);
                return;
            }
            if (doma.domado) { modo = modo == Modo.Fica ? Modo.Segue : Modo.Fica; presa = null; j.Aviso(modo == Modo.Fica ? $"{Titulo} vai esperar aqui." : $"{Titulo} vai com você."); return; }
            var c = Comida();
            if (c == null || !doma.Alimenta(c, Calmo)) return;
            j.mochila.Tira(c, 1);
            Som.Toca("come", Boca, 1, 22, especie.comprimento > 5 ? 0.6f : 0.85f);
            if (!doma.dormindo) { modo = Modo.Come; relogio = 5; }
            if (!doma.domado) return;
            bolsa = new Inventario(20);
            vida = especie.vida;
            modo = Modo.Segue;
            j.fauna.Domou(this);
            Som.Tela("amizade");
            j.Experiencia(30 + especie.doma * 4);
            j.Aviso($"{especie.nome} agora é sua companhia!");
        }

        public BichoSalvo Salvo() => new BichoSalvo { especie = especie.id, nome = nome, pos = transform.position, vida = vida, parado = modo == Modo.Fica, bolsa = bolsa };
        public void Restaura(BichoSalvo s)
        {
            nome = s.nome;
            vida = s.vida > 0 ? s.vida : especie.vida;
            doma.domado = true; doma.progresso = 1;
            bolsa = s.bolsa != null && s.bolsa.casas != null && s.bolsa.casas.Length > 0 ? s.bolsa : new Inventario(20);
            modo = s.parado ? Modo.Fica : Modo.Segue;
        }
        void OnDestroy() => rig?.Solta();
    }
}
