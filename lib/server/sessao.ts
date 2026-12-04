import { cookies } from 'next/headers'
import type { NextRequest, NextResponse } from 'next/server'
import { PAGINAS_DE_ENTRADA, type UsuarioSessao } from '@/lib/usuario'
import { segredoSessao } from './config'
import { agoraEmSegundos, assinar, cifrar, decifrar, verificar } from './token'

/**
 * Sessao do app: um cookie httpOnly assinado com os dados do usuario.
 *
 * Os Apps Princesa so validam a senha -- quem mantem a sessao e este app.
 * Sem "Lembrar de mim" o cookie e de sessao do navegador e o token vale 8h;
 * com ele, 30 dias. Como o cadastro central nao avisa quando alguem e
 * desativado, essa duracao e o tempo maximo que um usuario desativado ainda
 * consegue usar o sistema.
 */

export const COOKIE_SESSAO = 'cj_sessao'
/** Token da troca obrigatoria de senha temporaria (+ "lembrar" e destino do login). */
export const COOKIE_TROCA_SENHA = 'cj_troca_senha'
/** Token do link de definicao/redefinicao de senha do e-mail. */
export const COOKIE_REDEFINICAO = 'cj_redefinicao'

const DURACAO_PADRAO_S = 8 * 60 * 60
const DURACAO_LEMBRAR_S = 30 * 24 * 60 * 60
/** O token de senha temporaria dos Apps Princesa vale 5 minutos; o cookie nao passa disso. */
const DURACAO_TROCA_SENHA_S = 5 * 60
/**
 * O link do e-mail vale 30 min (redefinicao) ou 7 dias (boas-vindas); quem
 * vale e o token, conferido nos Apps Princesa. O cookie so precisa durar o
 * preenchimento do formulario -- depois, basta clicar no link de novo.
 */
const DURACAO_REDEFINICAO_S = 60 * 60

export interface TokenSessao {
  u: UsuarioSessao
  /** "Lembrar de mim": cookie persistente em vez de cookie de sessao do navegador. */
  l?: boolean
  exp: number
}

export interface TrocaSenhaPendente {
  /** Token dos Apps Princesa -- nunca sai do servidor em claro (cookie cifrado). */
  token: string
  lembrar: boolean
  destino: string
}

export function lerTokenSessao(token: string | undefined): TokenSessao | null {
  return verificar<TokenSessao>(token, segredoSessao())
}

export function lerSessao(token: string | undefined): UsuarioSessao | null {
  return lerTokenSessao(token)?.u ?? null
}

/** Usuario da requisicao atual, para Server Components e Route Handlers. */
export async function obterSessao(): Promise<UsuarioSessao | null> {
  return lerSessao((await cookies()).get(COOKIE_SESSAO)?.value)
}

export function gravarSessao(res: NextResponse, usuario: UsuarioSessao, lembrar: boolean, seguro: boolean) {
  const duracao = lembrar ? DURACAO_LEMBRAR_S : DURACAO_PADRAO_S
  const token: TokenSessao = { u: usuario, l: lembrar, exp: agoraEmSegundos() + duracao }
  definirCookieSessao(res, assinarSessao(token), token, seguro)
}

export function assinarSessao(token: TokenSessao): string {
  return assinar({ ...token }, segredoSessao())
}

/**
 * Escreve o cookie de sessao. Tambem usado para atualizar os dados do
 * usuario no meio da sessao (cargo mudou no cadastro central) sem estender o
 * prazo -- quem chama mantem o `exp` original.
 */
export function definirCookieSessao(res: NextResponse, valor: string, token: TokenSessao, seguro: boolean) {
  res.cookies.set(COOKIE_SESSAO, valor, {
    httpOnly: true,
    sameSite: 'lax',
    secure: seguro,
    path: '/',
    // Sem maxAge = cookie de sessao: some ao fechar o navegador.
    ...(token.l ? { maxAge: Math.max(0, token.exp - agoraEmSegundos()) } : {}),
  })
}

export function limparSessao(res: NextResponse) {
  res.cookies.set(COOKIE_SESSAO, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 })
}

/**
 * Tokens de senha dos Apps Princesa: o doc pede que fiquem no backend, nao no
 * navegador. Sem armazenamento de sessao no servidor, o cookie leva o token
 * cifrado (token.ts) -- o navegador guarda, mas nao le nem altera.
 */
function gravarCifrado(res: NextResponse, nome: string, dados: Record<string, unknown>, duracao: number, seguro: boolean) {
  res.cookies.set(nome, cifrar({ ...dados, exp: agoraEmSegundos() + duracao }, segredoSessao()), {
    httpOnly: true,
    sameSite: 'lax',
    secure: seguro,
    path: '/',
    maxAge: duracao,
  })
}

function limparCookie(res: NextResponse, nome: string) {
  res.cookies.set(nome, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 })
}

export function gravarTrocaSenha(res: NextResponse, pendente: TrocaSenhaPendente, seguro: boolean) {
  gravarCifrado(res, COOKIE_TROCA_SENHA, { ...pendente }, DURACAO_TROCA_SENHA_S, seguro)
}

/** Recebe o valor do cookie: serve a Route Handlers (`req.cookies`) e a paginas (`cookies()`). */
export function lerTrocaSenha(valor: string | undefined): TrocaSenhaPendente | null {
  const dados = decifrar<TrocaSenhaPendente & { exp: number }>(valor, segredoSessao())
  if (!dados || typeof dados.token !== 'string') return null
  return { token: dados.token, lembrar: dados.lembrar === true, destino: destinoSeguro(dados.destino) }
}

export const limparTrocaSenha = (res: NextResponse) => limparCookie(res, COOKIE_TROCA_SENHA)

export function gravarRedefinicao(res: NextResponse, token: string, seguro: boolean) {
  gravarCifrado(res, COOKIE_REDEFINICAO, { token }, DURACAO_REDEFINICAO_S, seguro)
}

export function lerRedefinicao(valor: string | undefined): string | null {
  const dados = decifrar<{ token: string; exp: number }>(valor, segredoSessao())
  return typeof dados?.token === 'string' ? dados.token : null
}

export const limparRedefinicao = (res: NextResponse) => limparCookie(res, COOKIE_REDEFINICAO)

/**
 * Para onde mandar o usuario depois de entrar: so caminhos internos.
 *
 * `//outro.site` e `/\outro.site` sao interpretados pelo navegador como
 * outro host -- aceitar isso faria do login um redirecionador aberto.
 */
export function destinoSeguro(valor: unknown): string {
  if (typeof valor !== 'string' || !valor.startsWith('/') || valor.startsWith('//') || valor.startsWith('/\\')) {
    return '/'
  }
  if (valor.startsWith('/api/') || PAGINAS_DE_ENTRADA.some((p) => valor === p || valor.startsWith(`${p}?`))) return '/'
  return valor
}

/**
 * Origem publica da requisicao (`https://host`), respeitando o proxy reverso.
 *
 * Atras do Caddy/nginx a requisicao chega como `http://app:3400`; os
 * cabecalhos X-Forwarded-* trazem o endereco que o navegador realmente usou.
 * E esse que vai como URL de retorno para os Apps Princesa, que conferem o
 * host contra o cadastrado no catalogo.
 */
export function origemPublica(req: NextRequest): string {
  const proto =
    req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || req.nextUrl.protocol.replace(/:$/, '')
  const host =
    req.headers.get('x-forwarded-host')?.split(',')[0]?.trim() || req.headers.get('host') || req.nextUrl.host
  return `${proto}://${host}`
}

export const ehHttps = (req: NextRequest) => origemPublica(req).startsWith('https://')

/**
 * POST vindo de outro site? Navegadores mandam `Origin` em todo POST
 * cross-site; se ele existir e nao bater com o nosso host, recusa.
 */
export function origemConfere(req: NextRequest): boolean {
  const origem = req.headers.get('origin')
  if (!origem) return true
  try {
    return new URL(origem).host === new URL(origemPublica(req)).host
  } catch {
    return false
  }
}
