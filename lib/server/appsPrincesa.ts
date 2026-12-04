import { unstable_rethrow } from 'next/navigation'
import { nivelDoCargo, type UsuarioSessao } from '@/lib/usuario'
import { configAppsPrincesa } from './config'

/**
 * Cliente da API interna dos Apps Princesa (cadastro central de usuarios).
 *
 * Contrato em docs/INTEGRACAO_USUARIOS.md. Sempre backend a backend: a
 * `X-Internal-Key` nunca pode chegar ao navegador, por isso este modulo so
 * e importado por Route Handlers, paginas do servidor e o proxy.
 *
 * Os Apps Princesa nao tem mais telas de senha: as telas sao deste app
 * (/esqueci-senha, /redefinir-senha, /trocar-senha) e daqui saem so as
 * chamadas.
 */

export interface UsuarioCentral {
  /** Chave fixa no cadastro central; login/matricula/cgc podem ser editados. */
  id: number
  login: string
  matricula: string | null
  /** CPF/CNPJ so com digitos. */
  cgc: string | null
  nome: string
  email: string | null
  perfil: string | null
  cargo: string | null
}

export type ResultadoLogin =
  | { tipo: 'ok'; usuario: UsuarioCentral }
  | { tipo: 'senha_temporaria'; token: string; usuario: UsuarioCentral | null }
  | { tipo: 'credenciais_invalidas' | 'usuario_inativo' | 'sem_acesso_app' | 'indisponivel' }

/** Erros de senha nova (§4) que a tela traduz. */
export type ErroSenhaNova =
  | { tipo: 'senha_curta'; tamanhoMinimo: number }
  | { tipo: 'senhas_diferentes' | 'token_expirado' | 'token_invalido' | 'indisponivel' }

export type ResultadoTrocaTemporaria =
  | { tipo: 'ok'; usuario: UsuarioCentral }
  | { tipo: 'usuario_inativo' | 'sem_acesso_app' }
  | ErroSenhaNova

export type ResultadoInspecao =
  | { tipo: 'ok'; tipoToken: 'boas_vindas' | 'redefinicao'; usuario: { nome: string; login: string } }
  | { tipo: 'token_expirado' | 'token_invalido' | 'indisponivel' }

export type ResultadoDisparo = { tipo: 'ok' } | { tipo: 'usuario_sem_email' | 'sem_acesso_app' | 'nao_encontrado' | 'indisponivel' }

const TEMPO_LIMITE_MS = 10_000

/** Hoje 8; vem na resposta `senha_curta`, este e so o reserva. */
const TAMANHO_MINIMO_PADRAO = 8

interface RespostaCentral {
  status: number
  corpo: Record<string, unknown>
}

/**
 * `dados` presente = POST com JSON; ausente = GET (so a listagem de usuarios).
 * `null` = nao deu para falar com a API (rede, timeout, resposta que nao e JSON).
 */
async function chamar(caminho: string, dados?: Record<string, unknown>): Promise<RespostaCentral | null> {
  const { url, chaveInterna } = configAppsPrincesa()
  try {
    const resposta = await fetch(`${url}/${caminho}`, {
      method: dados ? 'POST' : 'GET',
      headers: dados ? { 'Content-Type': 'application/json', 'X-Internal-Key': chaveInterna } : { 'X-Internal-Key': chaveInterna },
      body: dados ? JSON.stringify(dados) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    })
    const corpo = await resposta.json().catch(() => null)
    if (!corpo || typeof corpo !== 'object') {
      console.error(`[apps-princesa] ${caminho}: resposta sem JSON (HTTP ${resposta.status})`)
      return null
    }
    return { status: resposta.status, corpo }
  } catch (erro) {
    // Erros de controle do Next (pre-renderizacao, redirect) nao sao falha de rede.
    unstable_rethrow(erro)
    console.error(`[apps-princesa] ${caminho}: falha de comunicação`, erro instanceof Error ? erro.message : erro)
    return null
  }
}

/** Resposta fora do contrato: e problema de configuracao/versao, nao do usuario. Loga e trata como indisponivel. */
function inesperada(rota: string, { status, corpo }: RespostaCentral): { tipo: 'indisponivel' } {
  // 401 "Não autorizado." = chave interna errada; 400 "app_id inválido." = APP_ID errado.
  console.error(`[apps-princesa] ${rota}: resposta inesperada (HTTP ${status}): ${String(corpo.erro)}`)
  return { tipo: 'indisponivel' }
}

const textoOuNulo = (v: unknown) => (typeof v === 'string' && v ? v : null)

function lerUsuario(valor: unknown): UsuarioCentral | null {
  if (!valor || typeof valor !== 'object') return null
  const u = valor as Record<string, unknown>
  // So id, login e nome estao sempre presentes (§3).
  if (typeof u.id !== 'number' || typeof u.login !== 'string' || typeof u.nome !== 'string') return null
  return {
    id: u.id,
    login: u.login,
    matricula: textoOuNulo(u.matricula),
    cgc: textoOuNulo(u.cgc),
    nome: u.nome,
    email: textoOuNulo(u.email),
    perfil: textoOuNulo(u.perfil),
    cargo: textoOuNulo(u.cargo),
  }
}

/** Usuario da sessao deste app; `null` = sem matricula, que aqui e obrigatoria (lib/usuario.ts). */
export function usuarioDaSessao(u: UsuarioCentral): UsuarioSessao | null {
  if (!u.matricula) return null
  return { matricula: u.matricula, nome: u.nome, email: u.email, perfil: u.perfil, cargo: u.cargo, nivel: nivelDoCargo(u.cargo) }
}

/** `usuario` aceita login, matricula, CPF/CNPJ ou e-mail -- quem decide qual e a API central. */
export async function autenticar(usuario: string, senha: string): Promise<ResultadoLogin> {
  const resposta = await chamar('api/interno/usuarios/login', { usuario, senha, app_id: configAppsPrincesa().appId })
  if (!resposta) return { tipo: 'indisponivel' }
  const { corpo } = resposta

  if (corpo.sucesso === true) {
    const u = lerUsuario(corpo.usuario)
    if (u) return { tipo: 'ok', usuario: u }
    console.error('[apps-princesa] login: resposta de sucesso sem os dados do usuário')
    return { tipo: 'indisponivel' }
  }

  switch (corpo.erro) {
    case 'credenciais_invalidas':
    case 'usuario_inativo':
    case 'sem_acesso_app':
      return { tipo: corpo.erro }
    case 'senha_temporaria':
      if (typeof corpo.token === 'string' && corpo.token) {
        return { tipo: 'senha_temporaria', token: corpo.token, usuario: lerUsuario(corpo.usuario) }
      }
      break
  }
  return inesperada('login', resposta)
}

/** Traduz os erros comuns de definicao de senha (§4). `null` = nao e um deles. */
function erroSenhaNova(corpo: Record<string, unknown>): ErroSenhaNova | null {
  switch (corpo.erro) {
    case 'senha_curta':
      return { tipo: 'senha_curta', tamanhoMinimo: Number(corpo.tamanho_minimo) || TAMANHO_MINIMO_PADRAO }
    case 'senhas_diferentes':
    case 'token_expirado':
    case 'token_invalido':
      return { tipo: corpo.erro }
  }
  return null
}

/**
 * Envia (ou tenta enviar) os e-mails com o link apontando para `url`; se os
 * Apps Princesa recusarem a URL (host diferente do `link` cadastrado do app),
 * repete sem ela e o link cai no padrao `{link}/redefinir-senha`. Assim o
 * mesmo codigo serve em producao, em homologacao e em localhost.
 */
async function chamarComUrl(caminho: string, dados: Record<string, unknown>, url: string | undefined) {
  const resposta = await chamar(caminho, url ? { ...dados, url } : dados)
  if (url && resposta?.corpo.erro === 'url_invalida') {
    console.warn(`[apps-princesa] ${caminho}: url ${url} recusada; usando o link cadastrado do app`)
    return chamar(caminho, dados)
  }
  return resposta
}

/**
 * "Esqueci minha senha" (§5). A API responde igual exista ou nao o usuario --
 * e a tela tambem deve. `false` so quando a chamada falhou de verdade.
 */
export async function pedirRedefinicao(usuario: string, url?: string): Promise<boolean> {
  const resposta = await chamarComUrl('api/interno/usuarios/esqueci-senha', { usuario, app_id: configAppsPrincesa().appId }, url)
  if (!resposta) return false
  if (resposta.corpo.sucesso === true) return true
  inesperada('esqueci-senha', resposta)
  return false
}

/** Disparo administrativo (§8), com resposta explicita -- so para quem ja esta logado. */
export async function dispararReset(usuario: string, url?: string): Promise<ResultadoDisparo> {
  const resposta = await chamarComUrl('api/interno/usuarios/disparar-reset', { usuario, app_id: configAppsPrincesa().appId }, url)
  if (!resposta) return { tipo: 'indisponivel' }
  const { status, corpo } = resposta
  if (corpo.sucesso === true) return { tipo: 'ok' }
  if (corpo.erro === 'usuario_sem_email' || corpo.erro === 'sem_acesso_app') return { tipo: corpo.erro }
  if (status === 404 && corpo.erro !== 'app_nao_encontrado') return { tipo: 'nao_encontrado' }
  return inesperada('disparar-reset', resposta)
}

/** Tipo e dono do token do link do e-mail (§6), sem consumi-lo. */
export async function inspecionarToken(token: string): Promise<ResultadoInspecao> {
  const resposta = await chamar('api/interno/usuarios/inspecionar-token', { token })
  if (!resposta) return { tipo: 'indisponivel' }
  const { corpo } = resposta

  const u = corpo.usuario as Record<string, unknown> | undefined
  if (corpo.sucesso === true && (corpo.tipo === 'boas_vindas' || corpo.tipo === 'redefinicao') && typeof u?.nome === 'string') {
    return { tipo: 'ok', tipoToken: corpo.tipo, usuario: { nome: u.nome, login: typeof u.login === 'string' ? u.login : '' } }
  }
  if (corpo.erro === 'token_expirado' || corpo.erro === 'token_invalido') return { tipo: corpo.erro }
  return inesperada('inspecionar-token', resposta)
}

/** Define a senha pelo link do e-mail (§6). Nao abre sessao: o usuario entra pelo login depois. */
export async function redefinirSenha(token: string, senha: string, confirmarSenha: string): Promise<{ tipo: 'ok' } | ErroSenhaNova> {
  const resposta = await chamar('api/interno/usuarios/redefinir-senha', { token, senha, confirmar_senha: confirmarSenha })
  if (!resposta) return { tipo: 'indisponivel' }
  if (resposta.corpo.sucesso === true) return { tipo: 'ok' }
  return erroSenhaNova(resposta.corpo) ?? inesperada('redefinir-senha', resposta)
}

/** Troca obrigatoria da senha temporaria (§7). Sucesso equivale a um login. */
export async function trocarSenhaTemporaria(token: string, senha: string, confirmarSenha: string): Promise<ResultadoTrocaTemporaria> {
  const resposta = await chamar('api/interno/usuarios/trocar-senha-temporaria', { token, senha, confirmar_senha: confirmarSenha })
  if (!resposta) return { tipo: 'indisponivel' }
  const { corpo } = resposta

  if (corpo.sucesso === true) {
    const u = lerUsuario(corpo.usuario)
    if (u) return { tipo: 'ok', usuario: u }
    console.error('[apps-princesa] trocar-senha-temporaria: resposta de sucesso sem os dados do usuário')
    return { tipo: 'indisponivel' }
  }
  if (corpo.erro === 'usuario_inativo' || corpo.erro === 'sem_acesso_app') return { tipo: corpo.erro }
  return erroSenhaNova(corpo) ?? inesperada('trocar-senha-temporaria', resposta)
}

export interface UsuarioDoApp extends UsuarioCentral {
  ativo: boolean
  /** ISO, sem fuso (como vem dos Apps Princesa). */
  criadoEm: string | null
}

export interface ListagemDoApp {
  app: { id: number; nome: string; ativo: boolean }
  cargos: { nome: string; totalUsuarios: number }[]
  /** Todos com acesso via perfil -- inclusive inativos (`ativo: false`). */
  usuarios: UsuarioDoApp[]
}

/**
 * Quem tem acesso a ESTE app (APP_ID) e os cargos cadastrados nele.
 *
 * Vem completa, sem paginacao. App inativo no catalogo volta com `usuarios`
 * vazio -- a mesma regra do login: app inativo nao libera ninguem.
 * `null` = indisponivel (rede, chave errada, app inexistente: tudo logado).
 */
export async function listarUsuariosDoApp(): Promise<ListagemDoApp | null> {
  const caminho = `api/interno/apps/${configAppsPrincesa().appId}/usuarios`
  const resposta = await chamar(caminho)
  if (!resposta) return null
  const { status, corpo } = resposta

  const app = corpo.app as Record<string, unknown> | undefined
  if (corpo.sucesso !== true || !app || !Array.isArray(corpo.usuarios) || !Array.isArray(corpo.cargos)) {
    console.error(`[apps-princesa] listar usuários: resposta inesperada (HTTP ${status}): ${String(corpo.erro)}`)
    return null
  }

  const usuarios: UsuarioDoApp[] = []
  for (const bruto of corpo.usuarios) {
    const u = lerUsuario(bruto)
    if (!u) continue
    const extra = bruto as Record<string, unknown>
    usuarios.push({ ...u, ativo: extra.ativo === true, criadoEm: typeof extra.criado_em === 'string' ? extra.criado_em : null })
  }

  return {
    app: { id: Number(app.id), nome: String(app.nome ?? ''), ativo: app.ativo === true },
    cargos: (corpo.cargos as Record<string, unknown>[])
      .filter((c) => typeof c?.nome === 'string')
      .map((c) => ({ nome: c.nome as string, totalUsuarios: Number(c.total_usuarios) || 0 })),
    usuarios,
  }
}
