namespace AmazonSurvival
{
    /// <summary>
    /// Descobre a hora do passo pela posição do pé para a frente do corpo, em metros: no ar ele avança, para e começa a voltar
    /// com o chão. Esse ponto de virada é quando o pé pisa, em qualquer animação e velocidade.
    /// </summary>
    public sealed class Pegada
    {
        const float VOLTA = 0.035f, AVANCO = 0.12f;
        float frente = float.MinValue, tras = float.MaxValue;
        bool armado;

        /// <summary>Chamar uma vez por quadro. Verdadeiro no quadro em que o pé pisou.</summary>
        public bool Pisou(float z)
        {
            if (armado)
            {
                if (z > frente) frente = z;
                if (z > frente - VOLTA) return false;
                armado = false;
                tras = z;
                return true;
            }
            if (z < tras) tras = z;
            if (z > tras + AVANCO) { armado = true; frente = z; }
            return false;
        }
    }
}
