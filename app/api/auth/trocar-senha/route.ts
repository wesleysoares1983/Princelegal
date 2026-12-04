import type { NextRequest } from 'next/server'
import { trocarSenhaTemporaria, usuarioDaSessao } from '@/lib/server/appsPrincesa'
import { lerCorpo, lerSenhas, respostaErro, respostaErroSenha, respostaOk } from '@/lib/server/http/respostasAuth'
import { COOKIE_TROCA_SENHA, ehHttps, gravarSessao, lerTrocaSenha, limparTrocaSenha, origemConfere } from '@/lib/server/sessao'

/**
 * POST /api/auth/trocar-senha  { senha, confirmar_senha }
 *
 * Troca obrigatoria da senha temporaria (§7), depois de um login que
 * respondeu `senha_temporaria`. O token (5 min) esta no cookie cifrado
 * gravado pelo login. Sucesso vale como login: a sessao ja sai aberta, com
 * o "lembrar" e o destino daquele login.
 */
export async function POST(req: NextRequest) {
  if (!origemConfere(req)) return respostaErro(403, 'requisicao_invalida')

  const pendente = lerTrocaSenha(req.cookies.get(COOKIE_TROCA_SENHA)?.value)
  if (!pendente) return respostaErro(400, 'troca_expirada')

  const corpo = await lerCorpo(req)
  if (!corpo) return respostaErro(400, 'requisicao_invalida')
  const { senha, confirmarSenha } = lerSenhas(corpo)

  const resultado = await trocarSenhaTemporaria(pendente.token, senha, confirmarSenha)

  switch (resultado.tipo) {
    case 'ok': {
      const sessao = usuarioDaSessao(resultado.usuario)
      if (!sessao) {
        // A senha nova ja vale, mas sem matricula nao ha sessao aqui.
        const r = respostaErro(403, 'sem_matricula')
        limparTrocaSenha(r)
        return r
      }
      const r = respostaOk({ destino: pendente.destino })
      gravarSessao(r, sessao, pendente.lembrar, ehHttps(req))
      limparTrocaSenha(r)
      return r
    }
    case 'usuario_inativo':
    case 'sem_acesso_app': {
      // A senha NAO foi trocada (§7); nao ha o que tentar de novo.
      const r = respostaErro(403, resultado.tipo)
      limparTrocaSenha(r)
      return r
    }
    case 'token_expirado':
    case 'token_invalido': {
      const r = respostaErroSenha(resultado, 'troca')
      limparTrocaSenha(r)
      return r
    }
    default:
      // Senha curta / confirmacao diferente / indisponivel: o token segue valendo, da para corrigir.
      return respostaErroSenha(resultado, 'troca')
  }
}
