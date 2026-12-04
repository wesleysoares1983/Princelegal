import { NextResponse } from 'next/server'
import type { ErroSenhaNova } from '../appsPrincesa'

/**
 * Respostas das rotas /api/auth/* (login e telas de senha).
 *
 * Formato proprio, mais simples que o envelope de /api/v1: `{ ok, erro,
 * mensagem }`, com a mensagem pronta para a tela. Os codigos dos Apps
 * Princesa (docs/INTEGRACAO_USUARIOS.md §3-§7) sao traduzidos aqui, num
 * lugar so.
 */

export const MENSAGENS = {
  requisicao_invalida: 'Requisição inválida.',
  campos_obrigatorios: 'Informe seu usuário e a senha para continuar.',
  usuario_obrigatorio: 'Informe seu login, matrícula, CPF ou e-mail.',
  credenciais_invalidas: 'Usuário ou senha incorretos.',
  usuario_inativo: 'Seu usuário está desativado. Procure o administrador do sistema.',
  sem_acesso_app: 'Seu usuário não tem acesso a este sistema. Solicite a liberação ao administrador.',
  sem_matricula: 'Seu cadastro não tem matrícula, que é obrigatória neste sistema. Procure a TI para completar o cadastro.',
  usuario_sem_email: 'Seu cadastro não tem e-mail para receber o link. Procure a TI para trocar a senha.',
  indisponivel: 'Não foi possível validar o acesso agora. Tente novamente em alguns minutos.',
  muitas_tentativas: 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente de novo.',
  senhas_diferentes: 'A confirmação não confere com a nova senha.',
  token_expirado: 'Este link expirou. Peça um novo em “Esqueci minha senha”.',
  token_invalido: 'Este link não é mais válido (já foi usado ou foi substituído). Peça um novo em “Esqueci minha senha”.',
  link_ausente: 'Abra novamente o link recebido por e-mail para definir a senha.',
  troca_expirada: 'O tempo para definir a nova senha acabou. Entre de novo com a senha temporária.',
  troca_invalida: 'Esta troca de senha não é mais válida. Entre de novo com a sua senha.',
} as const

export type CodigoErro = keyof typeof MENSAGENS

const SEM_CACHE = { 'Cache-Control': 'private, no-store' }

export function respostaOk(dados: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: true, ...dados }, { headers: SEM_CACHE })
}

export function respostaErro(status: number, codigo: CodigoErro | 'senha_curta', mensagem?: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json(
    { ok: false, erro: codigo, mensagem: mensagem ?? MENSAGENS[codigo as CodigoErro], ...extra },
    { status, headers: SEM_CACHE },
  )
}

/** Corpo JSON como objeto; `null` = nao e JSON de objeto. */
export async function lerCorpo(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const corpo = await req.json()
    return corpo && typeof corpo === 'object' && !Array.isArray(corpo) ? corpo : null
  } catch {
    return null
  }
}

/** Senha e confirmacao do formulario. Nao sao aparadas: espaco pode fazer parte da senha. */
export function lerSenhas(corpo: Record<string, unknown>) {
  return {
    senha: typeof corpo.senha === 'string' ? corpo.senha : '',
    confirmarSenha: typeof corpo.confirmar_senha === 'string' ? corpo.confirmar_senha : '',
  }
}

/**
 * Erro de senha nova (§4). Os erros de token mudam de texto conforme a tela:
 * no link do e-mail, a saida e pedir outro link; na troca obrigatoria, entrar
 * de novo com a senha temporaria.
 */
export function respostaErroSenha(resultado: ErroSenhaNova, contexto: 'link' | 'troca') {
  switch (resultado.tipo) {
    case 'senha_curta':
      return respostaErro(400, 'senha_curta', `A senha precisa ter pelo menos ${resultado.tamanhoMinimo} caracteres.`, {
        tamanhoMinimo: resultado.tamanhoMinimo,
      })
    case 'senhas_diferentes':
      return respostaErro(400, 'senhas_diferentes')
    case 'token_expirado':
      return respostaErro(400, contexto === 'link' ? 'token_expirado' : 'troca_expirada')
    case 'token_invalido':
      return respostaErro(400, contexto === 'link' ? 'token_invalido' : 'troca_invalida')
    case 'indisponivel':
      return respostaErro(503, 'indisponivel')
  }
}
