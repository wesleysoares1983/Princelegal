/**
 * Usuario logado, como o app enxerga.
 *
 * Os dados vem do cadastro central (Apps Princesa) no login; o `nivel` e
 * derivado do cargo do usuario NESTE app, sempre pelo nome exato:
 *
 * - "ADMIN" -> administrador: faz tudo;
 * - "FUNCIONARIO" (o cargo padrao) -> cadastra e edita contratos e faz
 *   tudo em obrigacoes e tarefas; documentos, aditivos, renovacao e
 *   encerramento so consulta;
 * - cargo vazio ou qualquer outro nome -> somente leitura. Um cargo novo
 *   criado no cadastro central nunca ganha poder de escrita por acidente.
 */

export type NivelUsuario = 'admin' | 'funcionario' | 'leitura'

/**
 * Telas de entrada (login e senha): publicas, sem menu nem barra (Casca) e
 * nunca destino depois do login. /redefinir-senha abre tambem com sessao --
 * e onde cai o link do e-mail.
 */
export const PAGINAS_DE_ENTRADA = ['/login', '/esqueci-senha', '/redefinir-senha', '/trocar-senha']

/** Cargo padrao no cadastro central: cadastra (ver `podeCadastrar`). */
export const CARGO_PADRAO = 'FUNCIONARIO'

/**
 * A matricula e a identidade do usuario neste app (carimbos de autoria,
 * revalidacao da sessao): quem nao tem matricula no cadastro central nao
 * entra. O e-mail pode faltar -- sem ele a pessoa so nao e "envolvida" em
 * nenhum contrato (permissoes.ts).
 */
export interface UsuarioSessao {
  matricula: string
  nome: string
  email: string | null
  perfil: string | null
  cargo: string | null
  nivel: NivelUsuario
}

export function nivelDoCargo(cargo: string | null | undefined): NivelUsuario {
  if (cargo === 'ADMIN') return 'admin'
  if (cargo === CARGO_PADRAO) return 'funcionario'
  return 'leitura'
}

/** Cadastrar/editar contrato e tudo em obrigacoes e tarefas (admin e funcionario). */
export function podeCadastrar(usuario: Pick<UsuarioSessao, 'nivel'> | null | undefined): boolean {
  return usuario?.nivel === 'admin' || usuario?.nivel === 'funcionario'
}

/** Toda outra escrita: documentos, aditivo, renovacao (so admin). */
export function podeEscrever(usuario: Pick<UsuarioSessao, 'nivel'> | null | undefined): boolean {
  return usuario?.nivel === 'admin'
}
