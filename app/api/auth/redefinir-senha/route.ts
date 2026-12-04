import type { NextRequest } from 'next/server'
import { redefinirSenha } from '@/lib/server/appsPrincesa'
import { lerCorpo, lerSenhas, respostaErro, respostaErroSenha, respostaOk } from '@/lib/server/http/respostasAuth'
import { COOKIE_REDEFINICAO, lerRedefinicao, limparRedefinicao, origemConfere } from '@/lib/server/sessao'

/**
 * POST /api/auth/redefinir-senha  { senha, confirmar_senha }
 *
 * Formulario de /redefinir-senha (link do e-mail, §6). O token nao vem no
 * corpo: o proxy tirou ele da URL e guardou no cookie cifrado. Sucesso nao
 * abre sessao -- a tela manda para o login, onde a pessoa entra com a senha
 * nova.
 */
export async function POST(req: NextRequest) {
  if (!origemConfere(req)) return respostaErro(403, 'requisicao_invalida')

  const token = lerRedefinicao(req.cookies.get(COOKIE_REDEFINICAO)?.value)
  if (!token) return respostaErro(400, 'link_ausente')

  const corpo = await lerCorpo(req)
  if (!corpo) return respostaErro(400, 'requisicao_invalida')
  const { senha, confirmarSenha } = lerSenhas(corpo)

  const resultado = await redefinirSenha(token, senha, confirmarSenha)
  if (resultado.tipo === 'ok') {
    const res = respostaOk()
    limparRedefinicao(res)
    return res
  }

  const res = respostaErroSenha(resultado, 'link')
  // Token morto nao serve para uma segunda tentativa.
  if (resultado.tipo === 'token_expirado' || resultado.tipo === 'token_invalido') limparRedefinicao(res)
  return res
}
