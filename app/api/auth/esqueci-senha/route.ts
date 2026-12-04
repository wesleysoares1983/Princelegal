import type { NextRequest } from 'next/server'
import { pedirRedefinicao } from '@/lib/server/appsPrincesa'
import { LimiteTentativas } from '@/lib/server/http/limiteTentativas'
import { lerCorpo, respostaErro, respostaOk } from '@/lib/server/http/respostasAuth'
import { ipDaRequisicao } from '@/lib/server/http/rota'
import { origemConfere, origemPublica } from '@/lib/server/sessao'

/**
 * POST /api/auth/esqueci-senha  { usuario }
 *
 * Pede aos Apps Princesa o e-mail com o link para /redefinir-senha (§5).
 * A resposta e a mesma exista ou nao o usuario (e tenha ou nao e-mail) --
 * a tela e publica e nao pode revelar quem esta cadastrado.
 *
 * Os Apps Princesa nao limitam esta chamada; o limite e daqui: por IP e
 * por identificador digitado, para ninguem usar a tela para mandar e-mail
 * em massa nem encher a caixa de uma pessoa.
 */

const JANELA_MS = 15 * 60 * 1000
const porIp = new LimiteTentativas(10, JANELA_MS)
const porUsuario = new LimiteTentativas(3, JANELA_MS)

export const MENSAGEM_ENVIADO =
  'Se o usuário informado estiver cadastrado e tiver e-mail, enviamos um link para definir uma nova senha. O link vale 30 minutos.'

export async function POST(req: NextRequest) {
  if (!origemConfere(req)) return respostaErro(403, 'requisicao_invalida')

  const corpo = await lerCorpo(req)
  if (!corpo) return respostaErro(400, 'requisicao_invalida')
  const usuario = typeof corpo.usuario === 'string' ? corpo.usuario.trim() : ''
  if (!usuario) return respostaErro(400, 'usuario_obrigatorio')

  if (!porIp.consumir(ipDaRequisicao(req) ?? 'sem-ip') || !porUsuario.consumir(usuario.toLowerCase())) {
    return respostaErro(429, 'muitas_tentativas')
  }

  const enviado = await pedirRedefinicao(usuario, `${origemPublica(req)}/redefinir-senha`)
  if (!enviado) return respostaErro(503, 'indisponivel')
  return respostaOk({ mensagem: MENSAGEM_ENVIADO })
}
