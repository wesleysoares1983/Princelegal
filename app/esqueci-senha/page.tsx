'use client'

import { useState } from 'react'
import { AvisoEntrada, classeBotaoEntrada, classeCampoEntrada, LinkEntrada, TelaEntrada } from '@/components/TelaEntrada'

/**
 * "Esqueci minha senha" (docs/INTEGRACAO_USUARIOS.md §5).
 *
 * A resposta e sempre a mesma mensagem generica -- a tela e publica e nao
 * pode revelar quem esta cadastrado. Quem nao tem e-mail no cadastro central
 * nao recebe nada e precisa pedir uma senha temporaria a TI; o texto avisa.
 */
export default function EsqueciSenha() {
  const [usuario, setUsuario] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [enviado, setEnviado] = useState('')

  async function aoEnviar(e: React.FormEvent) {
    e.preventDefault()
    if (enviando) return
    if (!usuario.trim()) {
      setErro('Informe seu login, matrícula, CPF ou e-mail.')
      return
    }
    setErro('')
    setEnviando(true)
    try {
      const resposta = await fetch('/api/auth/esqueci-senha', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario: usuario.trim() }),
      })
      const dados = await resposta.json().catch(() => null)
      if (dados?.ok) setEnviado(dados.mensagem)
      else setErro(dados?.mensagem ?? 'Não foi possível enviar agora. Tente novamente.')
    } catch {
      setErro('Sem conexão com o servidor. Verifique a rede e tente novamente.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <TelaEntrada
      titulo="Esqueci minha senha"
      subtitulo="Informe seu usuário e enviaremos ao e-mail cadastrado um link para definir uma nova senha."
    >
      {enviado ? (
        <div className="space-y-4">
          <AvisoEntrada tipo="ok">{enviado}</AvisoEntrada>
          <p className="text-[12px] leading-relaxed text-tinta-fraca">
            Não chegou? Confira a caixa de spam. Se o seu cadastro não tiver e-mail, peça uma senha temporária à TI.
          </p>
          <LinkEntrada href="/login">Voltar ao login</LinkEntrada>
        </div>
      ) : (
        <form onSubmit={aoEnviar} className="space-y-4" noValidate>
          <label className="block space-y-1.5">
            <span className="text-[12px] font-medium text-tinta">Usuário</span>
            <input
              type="text"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              autoComplete="username"
              autoFocus
              placeholder="Login, matrícula, CPF ou e-mail"
              className={classeCampoEntrada}
            />
          </label>
          {erro && <AvisoEntrada tipo="erro">{erro}</AvisoEntrada>}
          <button type="submit" disabled={enviando} className={classeBotaoEntrada}>
            {enviando ? 'Enviando…' : 'Enviar link'}
          </button>
          <div className="text-center">
            <LinkEntrada href="/login">Voltar ao login</LinkEntrada>
          </div>
        </form>
      )}
    </TelaEntrada>
  )
}
