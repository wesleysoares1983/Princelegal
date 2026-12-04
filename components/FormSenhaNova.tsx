'use client'

import { useState } from 'react'
import { AvisoEntrada, classeBotaoEntrada, classeCampoEntrada, LinkEntrada } from './TelaEntrada'

/**
 * Formulario de senha nova, nos dois casos em que ele aparece:
 *
 * - `link`: /redefinir-senha, vindo do e-mail (§6). Sucesso NAO abre sessao:
 *   a pessoa entra pelo login com a senha nova.
 * - `troca`: /trocar-senha, depois de um login com senha temporaria (§7).
 *   Sucesso ja abre a sessao e segue para onde a pessoa ia.
 *
 * O token nunca passa por aqui: esta num cookie cifrado que so o servidor le.
 * As regras de senha sao dos Apps Princesa; a tela so mostra o que voltar.
 */

/** Erros depois dos quais o formulario nao serve mais: so resta o caminho indicado. */
const FINAIS: Record<string, { href: string; rotulo: string }> = {
  link_ausente: { href: '/esqueci-senha', rotulo: 'Pedir um novo link' },
  token_expirado: { href: '/esqueci-senha', rotulo: 'Pedir um novo link' },
  token_invalido: { href: '/esqueci-senha', rotulo: 'Pedir um novo link' },
  troca_expirada: { href: '/login', rotulo: 'Voltar ao login' },
  troca_invalida: { href: '/login', rotulo: 'Voltar ao login' },
  usuario_inativo: { href: '/login', rotulo: 'Voltar ao login' },
  sem_acesso_app: { href: '/login', rotulo: 'Voltar ao login' },
  sem_matricula: { href: '/login', rotulo: 'Voltar ao login' },
}

export function FormSenhaNova({ modo, login }: { modo: 'link' | 'troca'; login?: string }) {
  const [senha, setSenha] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [mostrar, setMostrar] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<{ codigo: string; mensagem: string } | null>(null)
  const [concluido, setConcluido] = useState(false)

  async function aoEnviar(e: React.FormEvent) {
    e.preventDefault()
    if (enviando) return
    if (!senha || !confirmar) {
      setErro({ codigo: 'campos', mensagem: 'Preencha a nova senha e a confirmação.' })
      return
    }
    if (senha !== confirmar) {
      setErro({ codigo: 'senhas_diferentes', mensagem: 'A confirmação não confere com a nova senha.' })
      return
    }
    setErro(null)
    setEnviando(true)
    try {
      const resposta = await fetch(modo === 'link' ? '/api/auth/redefinir-senha' : '/api/auth/trocar-senha', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senha, confirmar_senha: confirmar }),
      })
      const dados = await resposta.json().catch(() => null)
      if (dados?.ok) {
        if (modo === 'troca') {
          // Recarga completa: o layout le o cookie de sessao novo no servidor.
          window.location.assign(dados.destino ?? '/')
          return
        }
        setConcluido(true)
      } else {
        setErro({ codigo: dados?.erro ?? 'erro', mensagem: dados?.mensagem ?? 'Não foi possível salvar a senha. Tente novamente.' })
      }
    } catch {
      setErro({ codigo: 'rede', mensagem: 'Sem conexão com o servidor. Verifique a rede e tente novamente.' })
    }
    setEnviando(false)
  }

  if (concluido) {
    return (
      <div className="space-y-4">
        <AvisoEntrada tipo="ok">Senha definida. Entre com a nova senha.</AvisoEntrada>
        <a href="/login" className={`${classeBotaoEntrada} block text-center`}>
          Ir para o login
        </a>
      </div>
    )
  }

  const final = erro ? FINAIS[erro.codigo] : undefined
  if (erro && final) {
    return (
      <div className="space-y-4">
        <AvisoEntrada tipo="erro">{erro.mensagem}</AvisoEntrada>
        <LinkEntrada href={final.href}>{final.rotulo}</LinkEntrada>
      </div>
    )
  }

  return (
    <form onSubmit={aoEnviar} className="space-y-4" noValidate>
      {/* Para o gerenciador de senhas do navegador associar a senha nova ao usuario. */}
      <input type="text" autoComplete="username" value={login ?? ''} hidden readOnly />
      <label className="block space-y-1.5">
        <span className="text-[12px] font-medium text-tinta">Nova senha</span>
        <input
          type={mostrar ? 'text' : 'password'}
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          autoComplete="new-password"
          autoFocus
          className={classeCampoEntrada}
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-[12px] font-medium text-tinta">Confirme a nova senha</span>
        <input
          type={mostrar ? 'text' : 'password'}
          value={confirmar}
          onChange={(e) => setConfirmar(e.target.value)}
          autoComplete="new-password"
          className={classeCampoEntrada}
        />
      </label>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] text-tinta-fraca">Pelo menos 8 caracteres.</span>
        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-tinta-fraca">
          <input type="checkbox" checked={mostrar} onChange={(e) => setMostrar(e.target.checked)} className="accent-[var(--marca)]" />
          Mostrar senhas
        </label>
      </div>
      {erro && <AvisoEntrada tipo="erro">{erro.mensagem}</AvisoEntrada>}
      <button type="submit" disabled={enviando} className={classeBotaoEntrada}>
        {enviando ? 'Salvando…' : modo === 'troca' ? 'Salvar e entrar' : 'Salvar senha'}
      </button>
    </form>
  )
}
