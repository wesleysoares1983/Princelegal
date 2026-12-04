import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { FormSenhaNova } from '@/components/FormSenhaNova'
import { TelaEntrada } from '@/components/TelaEntrada'
import { COOKIE_TROCA_SENHA, lerTrocaSenha } from '@/lib/server/sessao'

export const metadata = { title: 'Nova senha · Contratos Jurídicos' }

/**
 * /trocar-senha -- troca obrigatoria depois de entrar com uma senha
 * temporaria definida pela TI (§7). So abre logo depois desse login: o token
 * (5 minutos) esta no cookie cifrado gravado por /api/auth/login. Sem ele,
 * volta para o login.
 */
export default async function TrocarSenha() {
  if (!lerTrocaSenha((await cookies()).get(COOKIE_TROCA_SENHA)?.value)) redirect('/login?erro=troca_expirada')

  return (
    <TelaEntrada
      titulo="Defina uma nova senha"
      subtitulo="Você entrou com uma senha temporária. Para continuar, escolha a sua senha definitiva — ela vale para todos os sistemas da Princesa."
    >
      <FormSenhaNova modo="troca" />
    </TelaEntrada>
  )
}
