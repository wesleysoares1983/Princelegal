import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cifrar } from '@/lib/server/token'
import { POST } from './route'

/** Senha nova pelo link do e-mail (§6) contra a API central simulada. */

const SEGREDO = process.env.SESSION_SECRET!
const fetchFalso = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchFalso.mockReset()
  vi.stubGlobal('fetch', fetchFalso)
})
afterEach(() => vi.unstubAllGlobals())

function central(status: number, corpo: unknown) {
  fetchFalso.mockResolvedValue(Response.json(corpo, { status }))
}

const doLink = (token = 'tok-email') => cifrar({ token, exp: Math.floor(Date.now() / 1000) + 3600 }, SEGREDO)

function redefinir(corpo: unknown, cookie: string | null = doLink()) {
  return POST(
    new NextRequest('http://localhost:3400/api/auth/redefinir-senha', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie: `cj_redefinicao=${cookie}` } : {}) },
      body: JSON.stringify(corpo),
    }),
  )
}

describe('POST /api/auth/redefinir-senha', () => {
  it('sucesso: token do cookie vai para a API, não abre sessão e apaga o cookie', async () => {
    central(200, { sucesso: true })
    const res = await redefinir({ senha: 'nova-senha', confirmar_senha: 'nova-senha' })

    const [url, init] = fetchFalso.mock.calls[0]
    expect(url).toBe('http://apps-princesa.teste/api/interno/usuarios/redefinir-senha')
    expect(JSON.parse(init!.body as string)).toEqual({ token: 'tok-email', senha: 'nova-senha', confirmar_senha: 'nova-senha' })
    expect(await res.json()).toEqual({ ok: true })
    expect(res.cookies.get('cj_sessao')).toBeUndefined()
    expect(res.cookies.get('cj_redefinicao')?.maxAge).toBe(0)
  })

  it('sem cookie -> link_ausente, sem chamar a API', async () => {
    const res = await redefinir({ senha: 'x', confirmar_senha: 'x' }, null)
    expect((await res.json()).erro).toBe('link_ausente')
    expect(fetchFalso).not.toHaveBeenCalled()
  })

  it('senhas diferentes: erro traduzido, cookie mantido', async () => {
    central(400, { sucesso: false, erro: 'senhas_diferentes' })
    const res = await redefinir({ senha: 'a-senha-1', confirmar_senha: 'a-senha-2' })
    expect((await res.json()).erro).toBe('senhas_diferentes')
    expect(res.cookies.get('cj_redefinicao')).toBeUndefined()
  })

  it.each(['token_expirado', 'token_invalido'])('%s -> mesmo código, apaga o cookie', async (erro) => {
    central(400, { sucesso: false, erro })
    const res = await redefinir({ senha: 'nova-senha', confirmar_senha: 'nova-senha' })
    expect((await res.json()).erro).toBe(erro)
    expect(res.cookies.get('cj_redefinicao')?.maxAge).toBe(0)
  })

  it('API fora do ar -> 503', async () => {
    fetchFalso.mockRejectedValue(new TypeError('fetch failed'))
    expect((await redefinir({ senha: 'nova-senha', confirmar_senha: 'nova-senha' })).status).toBe(503)
  })
})
