import Link from 'next/link'
import { Marca } from './Marca'

/**
 * Moldura das telas de senha (esqueci, redefinir pelo link, troca
 * obrigatoria): o mesmo fundo do login, com um cartao simples no centro.
 *
 * O login e uma imagem desenhada por inteiro (app/login/page.tsx); estas
 * telas tem texto que muda conforme o caso, entao sao montadas com os
 * componentes do sistema.
 */
export function TelaEntrada({ titulo, subtitulo, children }: { titulo: string; subtitulo?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="login-fundo flex min-h-screen items-center justify-center p-4">
      <main className="w-full max-w-[400px] rounded-2xl border border-borda bg-painel p-7 shadow-xl">
        <Marca />
        <h1 className="mt-6 text-[17px] font-semibold text-tinta">{titulo}</h1>
        {subtitulo && <p className="mt-1 text-[13px] leading-relaxed text-tinta-fraca">{subtitulo}</p>}
        <div className="mt-5">{children}</div>
      </main>
    </div>
  )
}

export const classeCampoEntrada =
  'w-full rounded-md border border-borda bg-painel-2 px-3 py-2 text-[13px] text-tinta placeholder:text-tinta-fraca focus:border-marca/60 focus:outline-none'

export const classeBotaoEntrada =
  'w-full rounded-md bg-marca px-4 py-2.5 text-[13px] font-semibold text-marca-tinta transition-opacity disabled:cursor-wait disabled:opacity-60'

/** Aviso dentro do cartao: erro (vermelho) ou confirmacao (verde). */
export function AvisoEntrada({ tipo, children }: { tipo: 'erro' | 'ok'; children: React.ReactNode }) {
  return (
    <p
      role={tipo === 'erro' ? 'alert' : 'status'}
      className={`rounded-md border px-3 py-2 text-[12px] leading-relaxed ${
        tipo === 'erro'
          ? 'border-status-vencido/40 bg-status-vencido-fraca text-status-vencido'
          : 'border-marca/40 bg-marca-fraca text-marca'
      }`}
    >
      {children}
    </p>
  )
}

export function LinkEntrada({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-[12px] font-medium text-marca hover:underline">
      {children}
    </Link>
  )
}
