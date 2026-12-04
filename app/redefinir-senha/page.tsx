import { cookies } from 'next/headers'
import { FormSenhaNova } from '@/components/FormSenhaNova'
import { AvisoEntrada, LinkEntrada, TelaEntrada } from '@/components/TelaEntrada'
import { inspecionarToken } from '@/lib/server/appsPrincesa'
import { COOKIE_REDEFINICAO, lerRedefinicao } from '@/lib/server/sessao'

export const metadata = { title: 'Definir senha · Contratos Jurídicos', referrer: 'no-referrer' as const }

/**
 * /redefinir-senha -- destino dos links dos e-mails de senha (§6): o de
 * boas-vindas (primeira senha) e o de redefinicao ("esqueci minha senha" ou
 * "alterar senha"). O caminho e fixo: os Apps Princesa montam o link como
 * `{link do app}/redefinir-senha?token=...`.
 *
 * Quando a pagina renderiza, o proxy ja tirou o token da URL e guardou no
 * cookie cifrado. Antes do formulario, o token e conferido (sem consumi-lo)
 * para escolher o texto -- ou mostrar logo que o link nao vale mais.
 */
export default async function RedefinirSenha() {
  const token = lerRedefinicao((await cookies()).get(COOKIE_REDEFINICAO)?.value)
  const inspecao = token ? await inspecionarToken(token) : null

  if (!inspecao || inspecao.tipo === 'token_expirado' || inspecao.tipo === 'token_invalido') {
    return (
      <TelaEntrada titulo="Link inválido ou expirado">
        <div className="space-y-4">
          <AvisoEntrada tipo="erro">
            {inspecao?.tipo === 'token_expirado'
              ? 'Este link expirou. Os links de redefinição valem 30 minutos.'
              : 'Este link não é mais válido — ele já foi usado, foi substituído por um mais novo ou está incompleto.'}
          </AvisoEntrada>
          <p className="text-[12px] leading-relaxed text-tinta-fraca">
            Peça um novo link abaixo. Se o seu cadastro não tiver e-mail, peça uma senha temporária à TI.
          </p>
          <div className="flex items-center justify-between">
            <LinkEntrada href="/esqueci-senha">Pedir um novo link</LinkEntrada>
            <LinkEntrada href="/login">Ir para o login</LinkEntrada>
          </div>
        </div>
      </TelaEntrada>
    )
  }

  if (inspecao.tipo !== 'ok') {
    return (
      <TelaEntrada titulo="Definir senha">
        <div className="space-y-4">
          <AvisoEntrada tipo="erro">Não foi possível conferir o link agora. Tente novamente em alguns minutos.</AvisoEntrada>
          <a href="/redefinir-senha" className="text-[12px] font-medium text-marca hover:underline">
            Tentar de novo
          </a>
        </div>
      </TelaEntrada>
    )
  }

  const { nome, login } = inspecao.usuario
  const boasVindas = inspecao.tipoToken === 'boas_vindas'

  return (
    <TelaEntrada
      titulo={boasVindas ? `Bem-vindo(a), ${nome.split(' ')[0]}` : 'Redefinir senha'}
      subtitulo={
        boasVindas ? (
          <>
            Defina sua senha para começar a usar o sistema.
            {login && (
              <>
                {' '}
                Seu login é <strong className="font-semibold text-tinta">{login}</strong>.
              </>
            )}
          </>
        ) : (
          <>Escolha uma nova senha para {login ? <strong className="font-semibold text-tinta">{login}</strong> : nome}.</>
        )
      }
    >
      <FormSenhaNova modo="link" login={login} />
    </TelaEntrada>
  )
}
