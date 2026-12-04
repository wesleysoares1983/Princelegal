import type { NextRequest } from 'next/server'
import { dispararReset } from '@/lib/server/appsPrincesa'
import { LimiteTentativas } from '@/lib/server/http/limiteTentativas'
import { respostaErro, respostaOk } from '@/lib/server/http/respostasAuth'
import { obterSessao, origemConfere, origemPublica } from '@/lib/server/sessao'

/**
 * POST /api/auth/alterar-senha -- "Alterar senha" da barra do topo.
 *
 * A senha mora no cadastro central; trocar e receber o link de redefinicao
 * no proprio e-mail. Como a pessoa ja esta logada, usa o disparo com
 * resposta explicita (§8) em vez do "esqueci minha senha" generico: da para
 * dizer "enviado para x@..." ou "seu cadastro nao tem e-mail".
 */

const porUsuario = new LimiteTentativas(3, 15 * 60 * 1000)

export async function POST(req: NextRequest) {
  if (!origemConfere(req)) return respostaErro(403, 'requisicao_invalida')
  const usuario = await obterSessao()
  if (!usuario) return respostaErro(401, 'requisicao_invalida', 'Sessão expirada. Entre novamente.')

  if (!porUsuario.consumir(usuario.matricula)) return respostaErro(429, 'muitas_tentativas')

  const resultado = await dispararReset(usuario.matricula, `${origemPublica(req)}/redefinir-senha`)
  switch (resultado.tipo) {
    case 'ok':
      return respostaOk({ mensagem: `Enviamos para ${usuario.email ?? 'o seu e-mail'} um link para definir a nova senha. Ele vale 30 minutos.` })
    case 'usuario_sem_email':
      return respostaErro(422, 'usuario_sem_email')
    case 'sem_acesso_app':
    case 'nao_encontrado':
      return respostaErro(403, 'sem_acesso_app')
    case 'indisponivel':
      return respostaErro(503, 'indisponivel')
  }
}
