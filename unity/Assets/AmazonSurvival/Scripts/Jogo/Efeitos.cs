using UnityEngine;
using UnityEngine.Rendering;

namespace AmazonSurvival
{
    /// <summary>Lascas, folhas e fogo, feitos por código.</summary>
    public static class Efeitos
    {
        static Mesh cubo;
        static MaterialPropertyBlock mpb;

        static Mesh Cubo()
        {
            if (cubo) return cubo;
            var g = GameObject.CreatePrimitive(PrimitiveType.Cube);
            cubo = g.GetComponent<MeshFilter>().sharedMesh;
            Object.Destroy(g);
            return cubo;
        }

        public static void Lascas(Vector3 p, Vector3 dir, Color cor, int n)
        {
            // um sistema por golpe: vive um segundo e some
            var go = new GameObject("Lascas");
            go.transform.SetPositionAndRotation(p, dir.sqrMagnitude > 1e-4f ? Quaternion.LookRotation(dir) : Quaternion.identity);
            var s = go.AddComponent<ParticleSystem>();
            s.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            var m = s.main;
            m.duration = 0.2f; m.loop = false; m.startLifetime = new ParticleSystem.MinMaxCurve(0.4f, 0.9f); m.startSpeed = new ParticleSystem.MinMaxCurve(1.5f, 4.5f);
            m.startSize3D = true; m.startSizeX = new ParticleSystem.MinMaxCurve(0.015f, 0.06f); m.startSizeY = new ParticleSystem.MinMaxCurve(0.006f, 0.02f); m.startSizeZ = new ParticleSystem.MinMaxCurve(0.02f, 0.09f);
            m.startRotation3D = true; m.startRotationX = m.startRotationY = m.startRotationZ = new ParticleSystem.MinMaxCurve(0, 6.28f);
            m.gravityModifier = 1.1f; m.simulationSpace = ParticleSystemSimulationSpace.World; m.stopAction = ParticleSystemStopAction.Destroy;
            var e = s.emission; e.rateOverTime = 0; e.SetBursts(new[] { new ParticleSystem.Burst(0, (short)n) });
            var f = s.shape; f.shapeType = ParticleSystemShapeType.Cone; f.angle = 42; f.radius = 0.05f;
            var g = s.rotationOverLifetime; g.enabled = true; g.z = new ParticleSystem.MinMaxCurve(-9, 9);
            var r = go.GetComponent<ParticleSystemRenderer>();
            r.renderMode = ParticleSystemRenderMode.Mesh; r.mesh = Cubo(); r.sharedMaterial = Jogo.I.acervo.lasca; r.shadowCastingMode = ShadowCastingMode.Off;
            mpb ??= new MaterialPropertyBlock();
            mpb.SetColor("_BaseColor", cor);
            r.SetPropertyBlock(mpb);
            s.Play();
        }

        /// <summary>Fogo com luz tremulante. "candela" é a força da luz.</summary>
        public static GameObject Chama(Transform pai, Vector3 local, float tamanho, float candela)
        {
            var go = new GameObject("Chama");
            go.transform.SetParent(pai, false);
            go.transform.localPosition = local;
            Labareda(go.transform, Jogo.I.acervo.fogo, tamanho, 26, 0.55f, 1.3f);
            if (candela > 60) Labareda(go.transform, Jogo.I.acervo.fumaca, tamanho * 1.3f, 5, 3.2f, 0.9f);
            var luz = new GameObject("Luz").AddComponent<Light>();
            luz.transform.SetParent(go.transform, false);
            luz.transform.localPosition = Vector3.up * tamanho * 0.7f;
            luz.type = LightType.Point; luz.range = 6 + candela * 0.08f; luz.intensity = candela; luz.color = new Color(1, 0.56f, 0.24f);
            luz.shadows = candela > 60 ? LightShadows.Soft : LightShadows.None;
            luz.gameObject.AddComponent<UnityEngine.Rendering.HighDefinition.HDAdditionalLightData>();
            luz.intensity = candela;
            luz.gameObject.AddComponent<Tremula>().baseCd = candela;
            return go;
        }

        static void Labareda(Transform pai, Material mat, float tam, float taxa, float vida, float vel)
        {
            var s = new GameObject("Particulas").AddComponent<ParticleSystem>();
            s.transform.SetParent(pai, false);
            s.transform.localRotation = Quaternion.Euler(-90, 0, 0);
            var m = s.main; m.startLifetime = new ParticleSystem.MinMaxCurve(vida * 0.6f, vida); m.startSpeed = vel * tam; m.startSize = new ParticleSystem.MinMaxCurve(tam * 0.5f, tam); m.startRotation = new ParticleSystem.MinMaxCurve(0, 6.28f); m.simulationSpace = ParticleSystemSimulationSpace.World;
            var e = s.emission; e.rateOverTime = taxa;
            var f = s.shape; f.shapeType = ParticleSystemShapeType.Cone; f.angle = 9; f.radius = tam * 0.28f;
            var t = s.sizeOverLifetime; t.enabled = true; t.size = new ParticleSystem.MinMaxCurve(1, vida > 1 ? AnimationCurve.EaseInOut(0, 0.4f, 1, 1.6f) : AnimationCurve.EaseInOut(0, 1, 1, 0));
            var r = s.GetComponent<ParticleSystemRenderer>(); r.sharedMaterial = mat; r.shadowCastingMode = ShadowCastingMode.Off;
        }
    }

    public sealed class Tremula : MonoBehaviour
    {
        public float baseCd = 100;
        Light luz;
        float s;
        void Awake() { luz = GetComponent<Light>(); s = Random.value * 100; }
        void Update() => luz.intensity = baseCd * (0.8f + 0.4f * Mathf.PerlinNoise(Time.time * 7, s));
    }
}
