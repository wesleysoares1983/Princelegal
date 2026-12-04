import { NextResponse, type NextRequest } from 'next/server'
import { autenticar, usuarioDaSessao } from '@/lib/server/appsPrincesa'
import { lerCorpo, respostaErro, respostaOk } from '@/lib/server/http/respostasAuth'
import { destinoSeguro, ehHttps, gravarSessao, gravarTrocaSenha, origemConfere } from '@/lib/server/sessao'

/**
 * POST /api/auth/login  { usuario, senha, lembrar?, destino? }
 *
 * Repassa o identificador (login, matricula, CPF/CNPJ ou e-mail) + senha aos
 * Apps Princesa e, se der certo, abre a sessao deste app. Respostas:
 * - 200 { ok: true, destino }                            -> sessao criada
 * - 200 { ok: false, acao: 'trocar_senha', url }         -> senha temporaria: o navegador vai para `url` (/trocar-senha)
 * - 4xx/503 { ok: false, erro, mensagem }                -> mensagem pronta para a tela
 *
 * Sem matricula no cadastro central nao entra (lib/usuario.ts): a resposta
 * diz isso com todas as letras, porque so a TI resolve.
 */
export async function POST(req: NextRequest) {
  if (!origemConfere(req)) return respostaErro(403, 'requisicao_invalida')

  const corpo = await lerCorpo(req)
  if (!corpo) return respostaErro(400, 'requisicao_invalida')

  const usuario = typeof corpo.usuario === 'string' ? corpo.usuario.trim() : ''
  // A senha nao e aparada: espaco no comeco/fim pode ser parte dela.
  const senha = typeof corpo.senha === 'string' ? corpo.senha : ''
  const lembrar = corpo.lembrar === true
  const destino = destinoSeguro(corpo.destino)

  if (!usuario || !senha) return respostaErro(400, 'campos_obrigatorios')

  const resultado = await autenticar(usuario, senha)

  switch (resultado.tipo) {
    case 'ok': {
      const sessao = usuarioDaSessao(resultado.usuario)
      if (!sessao) return respostaErro(403, 'sem_matricula')
      const res = respostaOk({ destino })
      gravarSessao(res, sessao, lembrar, ehHttps(req))
      return res
    }
    case 'senha_temporaria': {
      // Barra antes da troca: trocar a senha e depois nao conseguir entrar
      // seria pior do que nao deixar trocar.
      if (resultado.usuario && !resultado.usuario.matricula) return respostaErro(403, 'sem_matricula')
      // O token (5 min) fica no cookie cifrado, nunca no navegador em claro (§7).
      const res = NextResponse.json({ ok: false, acao: 'trocar_senha', url: '/trocar-senha' }, { headers: { 'Cache-Control': 'private, no-store' } })
      gravarTrocaSenha(res, { token: resultado.token, lembrar, destino }, ehHttps(req))
      return res
    }
    case 'credenciais_invalidas':
      return respostaErro(401, 'credenciais_invalidas')
    case 'usuario_inativo':
    case 'sem_acesso_app':
      return respostaErro(403, resultado.tipo)
    case 'indisponivel':
      return respostaErro(503, 'indisponivel')
  }
}
