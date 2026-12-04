/**
 * Limite de tentativas por chave (IP, identificador digitado), em janela
 * deslizante na memoria -- mesmo raciocinio de limiteUpload.ts: um processo
 * so, reiniciar zera, e para um limite de protecao isso basta.
 *
 * Usado nas rotas publicas que disparam e-mail ("esqueci minha senha"): os
 * Apps Princesa nao limitam essa chamada, quem a expoe e que deve limitar
 * (docs/INTEGRACAO_USUARIOS.md §5).
 */
export class LimiteTentativas {
  private readonly registros = new Map<string, number[]>()

  constructor(
    private readonly maximo: number,
    private readonly janelaMs: number,
    private readonly agora: () => number = Date.now,
  ) {}

  /** Registra a tentativa e diz se ela cabe na janela. Recusada nao conta. */
  consumir(chave: string): boolean {
    const limite = this.agora() - this.janelaMs
    const lista = (this.registros.get(chave) ?? []).filter((em) => em > limite)
    if (lista.length >= this.maximo) {
      this.registros.set(chave, lista)
      return false
    }
    lista.push(this.agora())
    this.registros.set(chave, lista)
    // Sem isto o mapa so cresce com chaves de quem nunca mais voltou.
    if (this.registros.size > 10_000) this.limpar(limite)
    return true
  }

  private limpar(limite: number) {
    for (const [chave, lista] of this.registros) {
      if (!lista.some((em) => em > limite)) this.registros.delete(chave)
    }
  }
}
